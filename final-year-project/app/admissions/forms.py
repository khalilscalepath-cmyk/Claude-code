from datetime import date

from django import forms

from ai.assistants import SUBJECTS

from .models import Application, ApplicationDocument, Referral, VisitBooking

GRADES = ["A1", "B2", "B3", "C4", "C5", "C6", "D7", "E8", "F9"]
OLEVEL_ROWS = 6
MAX_UPLOAD = 5 * 1024 * 1024
ALLOWED = {".pdf", ".jpg", ".jpeg", ".png"}
STATES = sorted([
    "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta",
    "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT Abuja", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi",
    "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto",
    "Taraba", "Yobe", "Zamfara",
])


def check_file(f):
    if not f:
        return f
    name = f.name.lower()
    if not any(name.endswith(ext) for ext in ALLOWED):
        raise forms.ValidationError("Upload a PDF, JPG or PNG file.")
    if f.size > MAX_UPLOAD:
        raise forms.ValidationError("Each file can be at most 5 MB.")
    return f


def blank_label(form, name, label):
    """Replace Django's '---------' with words."""
    f = form.fields[name]
    f.choices = [("", label)] + [c for c in f.choices if c[0] != ""]


class ApplicationForm(forms.ModelForm):
    olevel_doc = forms.FileField(required=False)
    jamb_doc = forms.FileField(required=False)
    birth_doc = forms.FileField(required=False)
    photo_doc = forms.FileField(required=False)
    agree = forms.BooleanField(required=True, error_messages={"required": "Tick the box to confirm the details are correct."})
    ref = forms.CharField(required=False, max_length=20)

    class Meta:
        model = Application
        fields = ["full_name", "email", "phone", "date_of_birth", "state_of_origin", "programme", "entry_mode",
                  "jamb_reg_no", "jamb_score", "guardian_name", "guardian_phone"]
        widgets = {"date_of_birth": forms.DateInput(attrs={"type": "date"}),
                   "state_of_origin": forms.Select(choices=[("", "Choose a state")] + [(s, s) for s in STATES])}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        blank_label(self, "programme", "Choose a programme")
        for i in range(OLEVEL_ROWS):
            defaults = ["English", "Mathematics"]
            self.fields[f"subject_{i}"] = forms.ChoiceField(
                choices=[("", "Choose a subject")] + [(s, s) for s in SUBJECTS], required=False,
                initial=defaults[i] if i < len(defaults) else "", widget=forms.Select(attrs={"class": "field"}))
            self.fields[f"grade_{i}"] = forms.ChoiceField(
                choices=[("", "Grade")] + [(g, g) for g in GRADES], required=False,
                widget=forms.Select(attrs={"class": "field font-mono"}))

    def clean_date_of_birth(self):
        d = self.cleaned_data["date_of_birth"]
        age = (date.today() - d).days // 365
        if not 14 <= age <= 45:
            raise forms.ValidationError("Check the date of birth.")
        return d

    def clean_phone(self):
        p = "".join(ch for ch in self.cleaned_data["phone"] if ch.isdigit() or ch == "+")
        if len(p.lstrip("+")) < 10:
            raise forms.ValidationError("Enter a phone number with at least 10 digits.")
        return p

    def clean_jamb_score(self):
        s = self.cleaned_data.get("jamb_score")
        if s is not None and s > 400:
            raise forms.ValidationError("UTME scores go up to 400.")
        return s

    def clean_olevel_doc(self):
        return check_file(self.cleaned_data.get("olevel_doc"))

    def clean_jamb_doc(self):
        return check_file(self.cleaned_data.get("jamb_doc"))

    def clean_birth_doc(self):
        return check_file(self.cleaned_data.get("birth_doc"))

    def clean_photo_doc(self):
        return check_file(self.cleaned_data.get("photo_doc"))

    def olevel_rows(self):
        return [(self[f"subject_{i}"], self[f"grade_{i}"]) for i in range(OLEVEL_ROWS)]

    def clean(self):
        data = super().clean()
        results = {}
        for i in range(OLEVEL_ROWS):
            s, g = data.get(f"subject_{i}"), data.get(f"grade_{i}")
            if s and g:
                results[s] = g
            elif s or g:
                self.add_error(f"grade_{i}", "Pick both the subject and the grade.")
        if len(results) < 5:
            raise forms.ValidationError("List at least five O'level subjects with their grades, English and Mathematics among them.")
        if not {"English", "Mathematics"} <= set(results):
            raise forms.ValidationError("Your O'level list needs English and Mathematics.")
        data["olevel_results"] = results
        return data

    DOC_FIELDS = {"olevel_doc": "olevel", "jamb_doc": "jamb", "birth_doc": "birth", "photo_doc": "photo"}


class StatusLookupForm(forms.Form):
    reference = forms.CharField(label="Application number", max_length=20)
    date_of_birth = forms.DateField(widget=forms.DateInput(attrs={"type": "date"}))


class DocumentUploadForm(forms.Form):
    kind = forms.ChoiceField(choices=ApplicationDocument.Kind.choices)
    file = forms.FileField()

    def clean_file(self):
        return check_file(self.cleaned_data["file"])


class VisitForm(forms.ModelForm):
    slot = forms.CharField()

    class Meta:
        model = VisitBooking
        fields = ["kind", "name", "phone", "email", "party_size", "programme", "note"]
        widgets = {"kind": forms.HiddenInput(), "note": forms.Textarea(attrs={"rows": 2})}
        labels = {"name": "Your name", "party_size": "How many people", "programme": "Programme of interest",
                  "note": "Anything we should know"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        blank_label(self, "programme", "Not sure yet")

    def clean_party_size(self):
        n = self.cleaned_data["party_size"]
        if not 1 <= n <= 6:
            raise forms.ValidationError("Book for 1 to 6 people.")
        return n


class ReferralForm(forms.ModelForm):
    class Meta:
        model = Referral
        fields = ["referrer_name", "referrer_contact", "friend_name", "friend_phone", "friend_email",
                  "relationship", "programme", "note"]
        labels = {"referrer_name": "Your name", "referrer_contact": "Your phone or e-mail",
                  "friend_name": "Their name", "friend_phone": "Their phone number", "friend_email": "Their e-mail",
                  "relationship": "They are your", "programme": "What might suit them", "note": "Anything Admissions should know"}
        widgets = {"note": forms.Textarea(attrs={"rows": 2})}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        blank_label(self, "relationship", "Choose one")
        blank_label(self, "programme", "Not sure yet")
