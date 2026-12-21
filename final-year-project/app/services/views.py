import csv
from decimal import Decimal, InvalidOperation
from io import TextIOWrapper

from django import forms
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from django.db import IntegrityError, transaction
from django.db.models import Count, Q, Sum
from django.http import HttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone

from accounts.models import Office, Student, User
from comms.models import Notification
from comms.notifications import NotificationService
from core.permissions import role_required

from .models import FeeItem, Payment, Ticket, TicketReply


# ---------------------------------------------------------------- fees
def fee_statement_for(student):
    """Balance is never stored: total fee items minus total payments (section 3.2.1)."""
    items = list(student.fee_items.all())
    payments = list(student.payments.select_related("recorded_by"))
    charged = sum((i.amount for i in items), Decimal(0))
    paid = sum((p.amount for p in payments), Decimal(0))
    return {"items": items, "payments": payments, "charged": charged, "paid": paid, "balance": charged - paid,
            "paid_percent": round(paid / charged * 100) if charged else 0}


@role_required("student")
def fees(request):
    st = fee_statement_for(request.user.student)
    return render(request, "services/fees.html", {"st": st, "student": request.user.student})


@role_required("student")
def fees_download(request):
    s = request.user.student
    st = fee_statement_for(s)
    response = HttpResponse(content_type="text/csv")
    response["Content-Disposition"] = f'attachment; filename="fee-statement-{s.matric_no.replace("/", "-")}.csv"'
    w = csv.writer(response)
    w.writerow(["MIU Connect fee statement", s.user.full_name, s.matric_no])
    w.writerow([])
    w.writerow(["Type", "Date", "Description", "Reference", "Amount (NGN)"])
    for i in st["items"]:
        w.writerow(["Charge", "", i.description, i.academic_session, f"{i.amount:.2f}"])
    for p in st["payments"]:
        w.writerow(["Payment", p.paid_on.isoformat(), "Payment received", p.receipt_no, f"-{p.amount:.2f}"])
    w.writerow(["", "", "Balance", "", f"{st['balance']:.2f}"])
    return response


def is_bursary(user):
    return user.is_faculty_admin or (user.is_office_staff and user.office_staff.office.name == "Bursary")


@login_required
def fee_records(request):
    """Every student's fee position, split into paid in full, part-paid and not paid (Bursary and Faculty Office)."""
    if not is_bursary(request.user):
        raise PermissionDenied
    from . import fee_reminders

    q = request.GET.get("q", "").strip()
    state = request.GET.get("state", "owing" if request.GET.get("owing") == "1" else "")
    everyone = fee_reminders.accounts()
    groups = {
        "paid": {"label": "Paid in full", "tone": "ok", "n": 0, "amount": Decimal(0)},
        "part": {"label": "Part-paid", "tone": "soon", "n": 0, "amount": Decimal(0)},
        "unpaid": {"label": "Not paid", "tone": "late", "n": 0, "amount": Decimal(0)},
    }
    for a in everyone:
        g = groups[a.state]
        g["n"] += 1
        g["amount"] += a.paid if a.state == "paid" else a.balance
    for key, g in groups.items():
        g["key"] = key
        g["share"] = round(g["n"] / len(everyone) * 100) if everyone else 0
    rows = everyone
    if q:
        ql = q.lower()
        rows = [a for a in rows if ql in a.student.matric_no.lower() or ql in a.student.user.full_name.lower()]
    if state == "owing":
        rows = [a for a in rows if a.balance > 0]
    elif state in groups:
        rows = [a for a in rows if a.state == state]
    rows = [{"s": a.student, "charged": a.charged, "paid": a.paid, "balance": a.balance, "state": a.state} for a in rows]
    totals = {
        "charged": sum((r["charged"] for r in rows), Decimal(0)), "paid": sum((r["paid"] for r in rows), Decimal(0)),
        "balance": sum((r["balance"] for r in rows), Decimal(0)), "owing": sum(1 for r in rows if r["balance"] > 0),
    }
    collected = sum((a.paid for a in everyone), Decimal(0))
    expected = sum((a.charged for a in everyone), Decimal(0))
    return render(request, "services/fee_records.html", {
        "rows": rows, "q": q, "state": state, "totals": totals, "groups": list(groups.values()),
        "collected": collected, "expected": expected, "collected_pct": round(collected / expected * 100) if expected else 0,
        "students": len(everyone), "next_reminder": (fee_reminders.schedule(n=1) or [None])[0],
    })


@login_required
def fee_reminder_page(request):
    """The automatic fee reminders: schedule, a preview of what each student gets, and what has gone out."""
    if not is_bursary(request.user):
        raise PermissionDenied
    from ai.assistants import model_enabled

    from . import fee_reminders

    if request.method == "POST":
        words, n = fee_reminders.run(stage=fee_reminders.next_stage())
        if n:
            messages.success(request, f"Demo run: {n} reminder{'s' if n != 1 else ''} ({words}) went to students' "
                                      "notifications. No e-mail or SMS was sent.")
        else:
            messages.info(request, f"Everyone who owes has already had the reminder for {words}.")
        return redirect("services:fee_reminders")
    owing = [a for a in fee_reminders.accounts() if a.balance > 0]
    upcoming = fee_reminders.schedule(n=6)
    next_words = upcoming[0][1] if upcoming else "the next reminder point"
    previews = []
    for a in sorted(owing, key=lambda a: -a.balance)[:4]:
        previews.append({"a": a, "text": fee_reminders.template_draft(a, next_words)})
    return render(request, "services/fee_reminders.html", {
        "deadline": fee_reminders.deadline(), "upcoming": upcoming, "owing": owing, "previews": previews,
        "history": fee_reminders.history(), "ai_on": model_enabled(),
        "owed": sum((a.balance for a in owing), Decimal(0)),
        "rule_before": fee_reminders.BEFORE_DEADLINE, "rule_after": fee_reminders.AFTER_EVERY,
    })


class PaymentForm(forms.ModelForm):
    paid_on = forms.DateField(widget=forms.DateInput(attrs={"type": "date"}), label="Date paid")

    class Meta:
        model = Payment
        fields = ["amount", "receipt_no", "paid_on"]
        labels = {"amount": "Amount (₦)", "receipt_no": "Bank receipt number"}


@login_required
def fee_student(request, pk):
    if not is_bursary(request.user):
        raise PermissionDenied
    s = get_object_or_404(Student.objects.select_related("user"), pk=pk)
    form = PaymentForm(request.POST or None, initial={"paid_on": timezone.localdate()})
    if request.method == "POST" and form.is_valid():
        p = form.save(commit=False)
        p.student, p.recorded_by = s, request.user
        p.save()
        NotificationService.notify([s.user], Notification.Kind.TICKET,
                                   f"The Bursary recorded your payment of ₦{p.amount:,.2f} ({p.receipt_no}).", reverse("services:fees"))
        messages.success(request, f"Payment {p.receipt_no} recorded for {s.user.full_name}.")
        return redirect("services:fee_student", s.pk)
    return render(request, "services/fee_student.html", {"s": s, "st": fee_statement_for(s), "form": form})


@login_required
def fee_import(request):
    """CSV import of payments: matric_no, amount, receipt_no, paid_on (YYYY-MM-DD)."""
    if not is_bursary(request.user) or request.method != "POST" or "file" not in request.FILES:
        return redirect("services:fee_records")
    added, problems = 0, []
    reader = csv.DictReader(TextIOWrapper(request.FILES["file"], encoding="utf-8-sig"))
    for n, row in enumerate(reader, start=2):
        try:
            s = Student.objects.get(matric_no=row["matric_no"].strip())
            with transaction.atomic():
                Payment.objects.create(student=s, amount=Decimal(row["amount"]), receipt_no=row["receipt_no"].strip(),
                                       paid_on=row["paid_on"].strip(), recorded_by=request.user)
            added += 1
        except Student.DoesNotExist:
            problems.append(f"row {n}: no student {row.get('matric_no')}")
        except (InvalidOperation, KeyError, ValueError):
            problems.append(f"row {n}: check the amount and date")
        except IntegrityError:
            problems.append(f"row {n}: receipt {row.get('receipt_no')} is already recorded")
    messages.success(request, f"Imported {added} payments." + (f" Skipped {len(problems)}: " + "; ".join(problems[:5]) if problems else ""))
    return redirect("services:fee_records")


# ---------------------------------------------------------------- complaints (student side)
class ComplaintForm(forms.ModelForm):
    details = forms.CharField(widget=forms.Textarea(attrs={"rows": 5}), label="What happened")

    class Meta:
        model = Ticket
        fields = ["office", "subject", "is_anonymous"]
        labels = {"office": "Send to", "is_anonymous": "Hide my name from staff"}


@role_required("student")
def my_tickets(request):
    form = ComplaintForm(request.POST or None)
    form.fields["office"].queryset = Office.objects.exclude(name="Admissions")
    if request.method == "POST" and form.is_valid():
        t = form.save(commit=False)
        t.raised_by, t.category = request.user, Ticket.Category.COMPLAINT
        t.save()
        TicketReply.objects.create(ticket=t, author=request.user, body=form.cleaned_data["details"])
        if t.office.head_user:
            NotificationService.notify([t.office.head_user], Notification.Kind.TICKET,
                                       f"New complaint {t.reference}: {t.subject}", reverse("services:ticket", args=[t.pk]))
        messages.success(request, f"Sent to {t.office.name} as {t.reference}. They should reply by {timezone.localtime(t.due_at):%a %d %b}.")
        return redirect("services:my_ticket", t.pk)
    tickets = Ticket.objects.filter(raised_by=request.user).select_related("office").annotate(n=Count("replies"))
    return render(request, "services/my_tickets.html", {"tickets": tickets, "form": form})


@role_required("student")
def my_ticket(request, pk):
    t = get_object_or_404(Ticket.objects.select_related("office"), pk=pk, raised_by=request.user)
    if request.method == "POST" and t.status != Ticket.Status.RESOLVED:
        body = request.POST.get("body", "").strip()
        if body:
            TicketReply.objects.create(ticket=t, author=request.user, body=body)
            return redirect("services:my_ticket", t.pk)
    return render(request, "services/ticket_student.html", {"t": t, "replies": t.replies.select_related("author")})


# ---------------------------------------------------------------- CRM inbox (office side)
def tickets_for(user):
    qs = Ticket.objects.select_related("office", "raised_by", "assigned_to")
    if user.is_faculty_admin:
        return qs
    if user.is_office_staff:
        return qs.filter(office=user.office_staff.office)
    if user.is_lecturer:
        return qs.filter(assigned_to=user)
    return qs.none()


@role_required("staff", "admin", "lecturer")
def crm(request):
    status = request.GET.get("status", "open")
    category = request.GET.get("category", "")
    qs = tickets_for(request.user)
    if category:
        qs = qs.filter(category=category)
    all_open = qs.exclude(status=Ticket.Status.RESOLVED)
    if status == "open":
        qs = all_open
    elif status in dict(Ticket.Status.choices):
        qs = qs.filter(status=status)
    now = timezone.now()
    counts = {
        "open": all_open.count(),
        "overdue": all_open.filter(due_at__lt=now).count(),
        "new": all_open.filter(status=Ticket.Status.NEW).count(),
        "callbacks": all_open.filter(category=Ticket.Category.CALLBACK).count(),
    }
    tickets = qs.annotate(n=Count("replies")).order_by("escalated", "due_at")
    tickets = sorted(tickets, key=lambda t: (not t.escalated, t.status == "resolved", t.due_at))
    return render(request, "services/crm.html", {
        "tickets": tickets, "status": status, "category": category, "counts": counts,
        "categories": Ticket.Category.choices, "now": now,
    })


@role_required("staff", "admin", "lecturer")
def ticket(request, pk):
    t = get_object_or_404(tickets_for(request.user), pk=pk)
    if request.method == "POST":
        action = request.POST.get("action")
        if action == "reply":
            body = request.POST.get("body", "").strip()
            if body:
                TicketReply.objects.create(ticket=t, author=request.user, body=body)
                if t.status == Ticket.Status.NEW:
                    t.status = Ticket.Status.IN_PROGRESS
                if t.raised_by:
                    NotificationService.notify([t.raised_by], Notification.Kind.TICKET,
                                               f"{t.office.name} replied to {t.reference}.", reverse("services:my_ticket", args=[t.pk]))
        elif action == "note":
            body = request.POST.get("body", "").strip()
            if body:
                TicketReply.objects.create(ticket=t, author=request.user, body=f"[Call note] {body}")
                if t.status == Ticket.Status.NEW:
                    t.status = Ticket.Status.IN_PROGRESS
        elif action == "assign":
            t.assigned_to = request.user
        elif action == "resolve":
            t.status = Ticket.Status.RESOLVED
            if t.raised_by:
                NotificationService.notify([t.raised_by], Notification.Kind.TICKET,
                                           f"{t.reference} was marked resolved by {t.office.name}.",
                                           reverse("services:my_ticket", args=[t.pk]))
        elif action == "reopen":
            t.status = Ticket.Status.IN_PROGRESS
        t.save()
        return redirect("services:ticket", t.pk)
    return render(request, "services/ticket_staff.html", {"t": t, "replies": t.replies.select_related("author"),
                                                          "now": timezone.now()})


@role_required("staff", "admin")
def leads(request):
    qs = tickets_for(request.user).filter(category=Ticket.Category.ADMISSIONS).prefetch_related("replies")
    stages = [
        ("New enquiries", qs.filter(status=Ticket.Status.NEW)),
        ("Being followed up", qs.filter(status=Ticket.Status.IN_PROGRESS)),
        ("Closed", qs.filter(status=Ticket.Status.RESOLVED)),
    ]
    return render(request, "services/leads.html", {"stages": stages})
