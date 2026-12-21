import json

from django import forms
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_POST

from academics.views import offering_or_403
from accounts.models import Office
from comms.models import Notification
from comms.notifications import NotificationService
from core.permissions import offerings_for, role_required
from services.models import Ticket, TicketReply

from .assistants import PROGRAMMES, INTERESTS, SUBJECTS, AdmissionsAdvisor, Receptionist, StudyAssistant, model_enabled
from .models import Document
from .retrieval import index_document

HISTORY_TURNS = 6


# ---------------------------------------------------------------- study assistant
@role_required("student")
def study(request, pk=None):
    offs = offerings_for(request.user).order_by("course__course_code")
    off = offering_or_403(request.user, pk) if pk else offs.first()
    key = f"study:{off.pk}"
    history = request.session.get(key, [])
    return render(request, "ai/study.html", {
        "offs": offs, "off": off, "history": history, "model_on": model_enabled(),
        "materials": off.documents.filter(source_type=Document.SourceType.COURSE_MATERIAL),
        "suggestions": _suggestions(off),
    })


def _suggestions(off):
    titles = [d.title.split(": ", 1)[-1] for d in off.documents.filter(source_type="course_material")[:3]]
    return [f"Explain {t.lower()} simply" for t in titles]


@require_POST
@role_required("student")
def study_ask(request, pk):
    off = offering_or_403(request.user, pk)
    question = request.POST.get("question", "").strip()[:1000]
    if not question:
        return render(request, "ai/_study_turn.html", {"empty": True})
    key = f"study:{off.pk}"
    history = request.session.get(key, [])
    api_history = []
    for turn in history[-HISTORY_TURNS:]:
        api_history += [{"role": "user", "content": turn["q"]}, {"role": "assistant", "content": turn["a"]}]
    result = StudyAssistant(off).answer(question, api_history)
    turn = {
        "q": question, "a": result["text"], "mode": result["mode"],
        "sources": [d.title for d in result["sources"]],
        "assignment": result["assignment"].title if result["assignment"] else "",
        "at": timezone.localtime().strftime("%H:%M"),
    }
    request.session[key] = (history + [turn])[-20:]
    return render(request, "ai/_study_turn.html", {"turn": turn})


@require_POST
@role_required("student")
def study_clear(request, pk):
    request.session.pop(f"study:{pk}", None)
    return redirect("ai:study_course", pk)


@role_required("student")
def quiz(request, pk):
    off = offering_or_403(request.user, pk)
    if request.method == "POST" and "answers" in request.POST:
        data = request.session.get(f"quiz:{off.pk}")
        if not data:
            return redirect("ai:quiz", off.pk)
        results, right = [], 0
        for i, q in enumerate(data["questions"]):
            try:
                picked = int(request.POST.get(f"q{i}", -1))
            except ValueError:
                picked = -1
            ok = picked == q["answer_index"]
            right += ok
            results.append({**q, "picked": picked, "ok": ok})
        return render(request, "ai/quiz.html", {"off": off, "results": results, "right": right,
                                                 "total": len(results), "topic": data.get("topic", ""), "mode": data["mode"]})
    topic = request.GET.get("topic", "").strip()[:120]
    data = None
    if "start" in request.GET:
        data = StudyAssistant(off).make_quiz(topic)
        data["topic"] = topic
        request.session[f"quiz:{off.pk}"] = data
    return render(request, "ai/quiz.html", {"off": off, "data": data, "topic": topic})


# ---------------------------------------------------------------- course materials (lecturer)
class MaterialForm(forms.Form):
    title = forms.CharField(max_length=160)
    text = forms.CharField(widget=forms.Textarea(attrs={"rows": 12}), label="Notes text",
                           help_text="Paste the text of your notes or slides. The study assistant answers only from what is here.")
    file = forms.FileField(required=False, label="Original file (optional)")


@role_required("lecturer")
def material_new(request, pk):
    off = offering_or_403(request.user, pk)
    form = MaterialForm(request.POST or None, request.FILES or None)
    if request.method == "POST" and form.is_valid():
        d = Document.objects.create(source_type=Document.SourceType.COURSE_MATERIAL, offering=off,
                                    title=form.cleaned_data["title"], file_path=form.cleaned_data.get("file"),
                                    approved_by=request.user)
        n = index_document(d, form.cleaned_data["text"])
        messages.success(request, f"Uploaded. The study assistant can now use it ({n} passages).")
        return redirect("academics:course", off.pk)
    return render(request, "ai/material_form.html", {"off": off, "form": form})


# ---------------------------------------------------------------- knowledge base (office staff)
class ArticleForm(forms.Form):
    title = forms.CharField(max_length=160)
    text = forms.CharField(widget=forms.Textarea(attrs={"rows": 10}))


@role_required("staff", "admin")
def knowledge(request):
    user = request.user
    office = user.office_staff.office if user.is_office_staff else None
    form = ArticleForm(request.POST or None)
    if request.method == "POST":
        if "approve" in request.POST:
            d = get_object_or_404(Document, pk=request.POST["approve"], source_type="knowledge_base")
            if office and d.office_id != office.pk:
                raise PermissionDenied
            d.approved_by = user
            d.save()
            messages.success(request, f"“{d.title}” is approved. The receptionist can now use it.")
            return redirect("ai:knowledge")
        if form.is_valid():
            d = Document.objects.create(source_type=Document.SourceType.KNOWLEDGE_BASE,
                                        office=office or Office.objects.first(), title=form.cleaned_data["title"])
            index_document(d, form.cleaned_data["text"])
            messages.success(request, "Saved as a draft. Approve it when it's ready for the public.")
            return redirect("ai:knowledge")
    docs = Document.objects.filter(source_type="knowledge_base").select_related("office", "approved_by")
    if office:
        docs = docs.filter(office=office)
    return render(request, "ai/knowledge.html", {"docs": docs, "form": form, "office": office})


# ---------------------------------------------------------------- public page
def visit(request):
    history = request.session.get("reception", [])
    return render(request, "ai/visit.html", {
        "history": history, "interests": INTERESTS, "subjects": SUBJECTS, "model_on": model_enabled(),
        "offices": Office.objects.exclude(name="Admissions"), "programme_count": len(PROGRAMMES),
    })


@require_POST
def visit_ask(request):
    question = request.POST.get("question", "").strip()[:600]
    if not question:
        return render(request, "ai/_reception_turn.html", {"empty": True})
    history = request.session.get("reception", [])
    api_history = []
    for t in history[-HISTORY_TURNS:]:
        if t["kind"] == "answer":
            api_history += [{"role": "user", "content": t["q"]}, {"role": "assistant", "content": t["a"]}]
    r = Receptionist().answer(question, api_history)
    turn = {"q": question, "a": r["text"], "kind": r["kind"], "mode": r["mode"],
            "sources": [d.title for d in r["sources"]], "at": timezone.localtime().strftime("%H:%M")}
    request.session["reception"] = (history + [turn])[-20:]
    return render(request, "ai/_reception_turn.html", {"turn": turn, "index": len(history),
                                                       "offices": Office.objects.exclude(name="Admissions")})


class CallbackForm(forms.Form):
    name = forms.CharField(max_length=120)
    phone = forms.RegexField(regex=r"^[0-9+ ]{7,16}$", max_length=20, error_messages={"invalid": "Enter a phone number."})
    office = forms.ModelChoiceField(queryset=Office.objects.all(), required=False)
    question = forms.CharField(max_length=600)


@require_POST
def visit_callback(request):
    form = CallbackForm(request.POST)
    if not form.is_valid():
        return render(request, "ai/_callback_done.html", {"error": "Please give your name and a phone number."})
    office = form.cleaned_data["office"] or Office.objects.filter(name="Faculty Office").first()
    t = Ticket.objects.create(category=Ticket.Category.CALLBACK, subject=form.cleaned_data["question"][:160],
                              office=office, contact_name=form.cleaned_data["name"],
                              contact_phone=form.cleaned_data["phone"])
    TicketReply.objects.create(ticket=t, body=(
        "Raised by the AI receptionist on the public page. Visitor's question: " + form.cleaned_data["question"]))
    if office.head_user:
        NotificationService.notify([office.head_user], Notification.Kind.TICKET,
                                   f"Call-back request {t.reference} from {t.contact_name}", reverse("services:ticket", args=[t.pk]))
    return render(request, "ai/_callback_done.html", {"t": t})


def advisor(request):
    interests = request.POST.getlist("interests")
    credits = request.POST.getlist("credits")
    goal = request.POST.get("goal", "").strip()[:300]
    if request.method != "POST":
        return redirect(reverse("ai:visit") + "#advisor")
    if len(credits) < 3:
        return render(request, "ai/_advisor_result.html", {"error": "Tick the O'Level subjects you have a credit in (at least three)."})
    result = AdmissionsAdvisor().recommend_courses(interests, credits, goal)
    request.session["advisor"] = {"interests": interests, "credits": credits, "goal": goal,
                                  "picks": [p["programme"]["name"] for p in result["picks"]],
                                  "eligible": [p["eligible"] for p in result["picks"]]}
    return render(request, "ai/_advisor_result.html", {"result": result})


class VisitForm(forms.Form):
    name = forms.CharField(max_length=120)
    phone = forms.RegexField(regex=r"^[0-9+ ]{7,16}$", max_length=20)
    date = forms.DateField(widget=forms.DateInput(attrs={"type": "date"}))
    kind = forms.ChoiceField(choices=[("visit", "Campus visit"), ("counselling", "Counselling session")])


@require_POST
def advisor_book(request):
    form = VisitForm(request.POST)
    if not form.is_valid():
        return render(request, "ai/_callback_done.html", {"error": "Please give your name, phone number and a date."})
    s = request.session.get("advisor", {})
    office = Office.objects.get(name="Admissions")
    kind = dict(form.fields["kind"].choices)[form.cleaned_data["kind"]].lower()
    t = Ticket.objects.create(category=Ticket.Category.ADMISSIONS, office=office,
                              subject=f"Applicant interested in {s.get('picks', ['a computing programme'])[0].replace('B.Sc. ', '')}, wants a {kind}",
                              contact_name=form.cleaned_data["name"], contact_phone=form.cleaned_data["phone"])
    summary = (
        f"Admissions advisor summary: interests {', '.join(s.get('interests', [])) or 'not given'}. "
        f"Credits: {', '.join(s.get('credits', []))}. Goal: {s.get('goal') or 'not given'}. "
        f"Recommended: {', '.join(s.get('picks', []))}. Asked for a {kind} on {form.cleaned_data['date']:%a %d %b %Y}."
    )
    TicketReply.objects.create(ticket=t, body=summary)
    if office.head_user:
        NotificationService.notify([office.head_user], Notification.Kind.TICKET, f"New admissions lead {t.reference}",
                                   reverse("services:ticket", args=[t.pk]))
    return render(request, "ai/_callback_done.html", {"t": t, "booked": True, "date": form.cleaned_data["date"]})
