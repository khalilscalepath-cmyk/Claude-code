"""Public admissions pages (no login) and the Admissions office's view of them."""

from functools import wraps

from django.contrib import messages
from django.core.exceptions import PermissionDenied
from django.db.models import Count, Q
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_POST

from accounts.models import User
from comms.models import Notification
from comms.notifications import NotificationService
from core.permissions import role_required

from . import booking
from .forms import ApplicationForm, DocumentUploadForm, ReferralForm, StatusLookupForm, VisitForm
from .models import Application, ApplicationDocument, Referral, VisitBooking
from .referrals import code_for, student_for_code


def admissions_staff():
    return User.objects.filter(Q(office_staff__office__name="Admissions") | Q(role="admin"), is_active=True)


def admissions_only(view):
    """Admissions office staff and the faculty administrator."""

    @wraps(view)
    @role_required("staff", "admin")
    def wrapper(request, *args, **kwargs):
        u = request.user
        if u.role == "staff" and u.office_staff.office.name != "Admissions":
            raise PermissionDenied
        return view(request, *args, **kwargs)

    return wrapper


# ------------------------------------------------------------------ public: apply
def apply(request):
    ref_code = (request.POST.get("ref") or request.GET.get("ref") or "").strip().upper()
    referrer = student_for_code(ref_code)
    if request.method == "POST":
        form = ApplicationForm(request.POST, request.FILES)
        if form.is_valid():
            app = form.save(commit=False)
            app.olevel_results = form.cleaned_data["olevel_results"]
            app.referred_by = referrer
            # A referral made for this person (same phone or e-mail) is linked too.
            app.referral = (Referral.objects.filter(Q(friend_phone=app.phone) | Q(friend_email__iexact=app.email))
                            .exclude(friend_email="", friend_phone="").first())
            app.save()
            for field, kind in ApplicationForm.DOC_FIELDS.items():
                f = form.cleaned_data.get(field)
                if f:
                    ApplicationDocument.objects.create(application=app, kind=kind, file=f, original_name=f.name[:200], size_bytes=f.size)
            if app.referral:
                app.referral.status = Referral.Status.APPLIED
                app.referral.save(update_fields=["status"])
            NotificationService.notify(admissions_staff(), Notification.Kind.TICKET,
                                       f"New application {app.reference} from {app.full_name} for {app.programme}.",
                                       reverse("admissions:application", args=[app.pk]))
            request.session["last_application"] = app.reference
            return redirect("admissions:applied", reference=app.reference)
    else:
        form = ApplicationForm(initial={"programme": request.GET.get("programme", "")})
    doc_fields = [("olevel_doc", "O'level result (WAEC, NECO or NABTEB)", "file-text"),
                  ("jamb_doc", "UTME result slip", "id-card"),
                  ("birth_doc", "Birth certificate or age declaration", "file-check"),
                  ("photo_doc", "Passport photograph", "user-round")]
    return render(request, "admissions/apply.html", {"form": form, "ref_code": ref_code, "referrer": referrer,
                                                     "doc_fields": doc_fields})


def applied(request, reference):
    if request.session.get("last_application") != reference:
        return redirect("admissions:status")
    app = get_object_or_404(Application, reference=reference)
    return render(request, "admissions/applied.html", {"app": app})


def status(request):
    app, form = None, StatusLookupForm(request.GET or None)
    if form.is_bound and form.is_valid():
        app = Application.objects.filter(reference__iexact=form.cleaned_data["reference"].strip(),
                                         date_of_birth=form.cleaned_data["date_of_birth"]).prefetch_related("documents").first()
        if app:
            request.session["viewing_application"] = app.pk
        else:
            form.add_error(None, "We couldn't find an application with that number and date of birth.")
    elif request.session.get("viewing_application") and "reference" not in request.GET:
        app = Application.objects.filter(pk=request.session["viewing_application"]).prefetch_related("documents").first()
    steps = []
    if app:
        order = [Application.Status.SUBMITTED, Application.Status.REVIEW, Application.Status.OFFER]
        current = {Application.Status.DOCUMENTS: 1, Application.Status.DECLINED: 2}.get(app.status, order.index(app.status) if app.status in order else 0)
        labels = ["Application received", "Being reviewed", "Decision"]
        steps = [{"label": l, "done": i < current or (i == current and app.status in {"offer", "declined"}),
                  "current": i == current} for i, l in enumerate(labels)]
    first_missing = ""
    if app:
        have = {d.kind for d in app.documents.all()}
        first_missing = next((k for k, _ in ApplicationDocument.Kind.choices if k in ApplicationDocument.REQUIRED and k not in have), "")
    return render(request, "admissions/status.html", {"form": form, "app": app, "steps": steps,
                                                      "upload": DocumentUploadForm(initial={"kind": first_missing})})


@require_POST
def status_upload(request):
    app = get_object_or_404(Application, pk=request.session.get("viewing_application") or 0)
    form = DocumentUploadForm(request.POST, request.FILES)
    if form.is_valid():
        f = form.cleaned_data["file"]
        ApplicationDocument.objects.create(application=app, kind=form.cleaned_data["kind"], file=f,
                                           original_name=f.name[:200], size_bytes=f.size)
        if app.status == Application.Status.DOCUMENTS and not app.missing_documents:
            app.status = Application.Status.REVIEW
            app.save(update_fields=["status", "updated_at"])
        NotificationService.notify(admissions_staff(), Notification.Kind.TICKET,
                                   f"{app.full_name} uploaded a document to {app.reference}.",
                                   reverse("admissions:application", args=[app.pk]))
        messages.success(request, "Thank you. The document is attached to your application.")
    else:
        messages.error(request, " ".join(e for errs in form.errors.values() for e in errs))
    return redirect("admissions:status")


# ------------------------------------------------------------------ public: visits
def visit(request):
    kind = request.POST.get("kind") or request.GET.get("kind") or VisitBooking.Kind.TOUR
    if kind not in VisitBooking.Kind.values:
        kind = VisitBooking.Kind.TOUR
    form = VisitForm(request.POST or None, initial={"kind": kind, "party_size": 1})
    if request.method == "POST" and form.is_valid():
        slot = booking.parse_slot(kind, form.cleaned_data["slot"])
        need = form.cleaned_data["party_size"] if kind == VisitBooking.Kind.TOUR else 1
        if not slot or slot.left < need:
            form.add_error("slot", "That time has just filled up. Pick another one.")
        else:
            b = form.save(commit=False)
            b.starts_at = slot.starts_at
            b.save()
            NotificationService.notify(admissions_staff(), Notification.Kind.MEETING,
                                       f"{b.get_kind_display()} booked by {b.name} for {timezone.localtime(b.starts_at):%a %-d %b, %H:%M}.",
                                       reverse("admissions:home") + "?tab=visits")
            request.session["last_visit"] = b.reference
            return redirect("admissions:visit_booked", reference=b.reference)
    return render(request, "admissions/visit.html", {
        "form": form, "kind": kind, "days": booking.slots_for(kind), "kinds": VisitBooking.Kind.choices,
        "chosen": request.POST.get("slot", ""),
    })


def visit_booked(request, reference):
    if request.session.get("last_visit") != reference:
        return redirect("admissions:visit")
    return render(request, "admissions/visit_booked.html", {"b": get_object_or_404(VisitBooking, reference=reference)})


# ------------------------------------------------------------------ public: referrals
def refer(request):
    code = (request.GET.get("code") or "").upper()
    student = request.user if request.user.is_authenticated and request.user.is_student else student_for_code(code)
    initial = {}
    if student:
        initial = {"referrer_name": student.full_name, "referrer_contact": student.email}
    form = ReferralForm(request.POST or None, initial=initial)
    if request.method == "POST" and form.is_valid():
        r = form.save(commit=False)
        r.referrer_user = student
        r.save()
        NotificationService.notify(admissions_staff(), Notification.Kind.TICKET,
                                   f"{r.referrer_name} recommended the faculty to {r.friend_name}.",
                                   reverse("admissions:home") + "?tab=referrals")
        messages.success(request, f"Thank you, {r.referrer_name.split()[0]}. Admissions will get in touch with "
                                  f"{r.friend_name.split()[0]} within two working days. Your reference is {r.reference}.")
        return redirect(request.path + (f"?code={code}" if code else ""))
    my_code = code_for(request.user) if request.user.is_authenticated else ""
    return render(request, "admissions/refer.html", {"form": form, "student": student, "my_code": my_code,
                                                     "my_link": request.build_absolute_uri(reverse("admissions:apply") + f"?ref={my_code}") if my_code else ""})


# ------------------------------------------------------------------ staff
@admissions_only
def home(request):
    tab = request.GET.get("tab", "applications")
    apps = Application.objects.select_related("referred_by", "referral").annotate(n_docs=Count("documents"))
    status_filter = request.GET.get("status", "")
    if status_filter:
        apps = apps.filter(status=status_filter)
    visits = VisitBooking.objects.filter(starts_at__gte=timezone.now() - timezone.timedelta(days=1))
    referrals = Referral.objects.select_related("referrer_user").prefetch_related("applications")
    counts = {
        "applications": Application.objects.count(),
        "new": Application.objects.filter(status=Application.Status.SUBMITTED).count(),
        "documents": Application.objects.filter(status=Application.Status.DOCUMENTS).count(),
        "offers": Application.objects.filter(status=Application.Status.OFFER).count(),
        "visits": visits.exclude(status=VisitBooking.Status.CANCELLED).count(),
        "referrals": Referral.objects.count(),
    }
    top_referrers = (Referral.objects.exclude(referrer_user=None).values("referrer_user__full_name")
                     .annotate(n=Count("referral_id")).order_by("-n")[:5])
    stat_cards = [
        (counts["applications"], "applications", ""),
        (counts["new"], "waiting to be reviewed", "soon" if counts["new"] else ""),
        (counts["documents"], "waiting on documents", "soon" if counts["documents"] else ""),
        (counts["offers"], "provisional offers", "ok"),
        (counts["visits"], "visits coming up", ""),
        (counts["referrals"], "referrals", ""),
    ]
    return render(request, "admissions/staff_home.html", {"stat_cards": stat_cards,
        "tab": tab, "apps": apps, "visits": visits, "referrals": referrals, "counts": counts,
        "statuses": Application.Status.choices, "status_filter": status_filter, "top_referrers": top_referrers,
    })


@admissions_only
def application(request, pk):
    app = get_object_or_404(Application.objects.select_related("referred_by", "referral"), pk=pk)
    if request.method == "POST":
        new = request.POST.get("status")
        if new in Application.Status.values:
            app.status = new
        app.applicant_message = request.POST.get("applicant_message", app.applicant_message).strip()
        app.staff_note = request.POST.get("staff_note", app.staff_note).strip()
        app.save()
        messages.success(request, f"Saved. The applicant now sees “{app.get_status_display()}” on the status page.")
        return redirect("admissions:application", pk=app.pk)
    from ai.assistants import PROGRAMMES
    prog = next((p for p in PROGRAMMES if p["name"] == app.programme), None)
    core_ok = prog and prog["olevel_core"] <= set(app.credits)
    return render(request, "admissions/application.html", {
        "app": app, "documents": app.documents.all(), "statuses": Application.Status.choices,
        "programme": prog, "core_ok": core_ok, "credit_count": len(app.credits),
    })


@admissions_only
def document(request, pk):
    doc = get_object_or_404(ApplicationDocument, pk=pk)
    try:
        return FileResponse(doc.file.open("rb"), filename=doc.original_name, as_attachment=False)
    except FileNotFoundError:
        raise Http404("This demo file is no longer stored on this server.")


@admissions_only
@require_POST
def visit_status(request, pk):
    b = get_object_or_404(VisitBooking, pk=pk)
    if request.POST.get("status") in VisitBooking.Status.values:
        b.status = request.POST["status"]
        b.save(update_fields=["status"])
    return redirect(reverse("admissions:home") + "?tab=visits")


@admissions_only
@require_POST
def referral_status(request, pk):
    r = get_object_or_404(Referral, pk=pk)
    if request.POST.get("status") in Referral.Status.values:
        r.status = request.POST["status"]
        r.save(update_fields=["status"])
    return redirect(reverse("admissions:home") + "?tab=referrals")
