"""The three AI assistants (Figure 3.2: AIAssistant and its subclasses).

Each assistant retrieves passages first and only then asks the language
model, with instructions to answer from those passages alone (Figure 3.6).
With no ANTHROPIC_API_KEY the assistants still work in an offline demo mode:
they build the reply from the retrieved passages with fixed wording, and the
page says so. Only the question, the passages and assignment titles are sent
to the model, never fee records or personal details.
"""

import json
import logging
import random
import re

from django.conf import settings

from .models import Document
from .retrieval import RetrievalService, cosine, embed, tokens

log = logging.getLogger(__name__)


# ---------------------------------------------------------------- model call
def _client():
    if not settings.ANTHROPIC_API_KEY:
        return None
    try:
        import anthropic
    except ImportError:
        return None
    return anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY)


def call_model(system, messages, schema=None, max_tokens=2000):
    """Return the model's text, or None when the model is off or fails.

    Refusals fall back to another model on the server side; if the final
    answer is still a refusal we treat it as no answer.
    """
    client = _client()
    if client is None:
        return None
    import anthropic

    kwargs = {
        "model": settings.ANTHROPIC_MODEL,
        "max_tokens": max_tokens,
        "system": system,
        "messages": messages,
        "output_config": {"effort": "medium"},
        "betas": ["server-side-fallback-2026-07-01"],
        "fallbacks": "default",
    }
    if schema:
        kwargs["output_config"]["format"] = {"type": "json_schema", "schema": schema}
    try:
        response = client.beta.messages.create(**kwargs)
    except anthropic.RateLimitError:
        log.warning("AI rate limited")
        return None
    except anthropic.APIStatusError as exc:
        log.warning("AI service error %s", exc.status_code)
        return None
    except anthropic.APIConnectionError:
        log.warning("AI service unreachable")
        return None
    if response.stop_reason == "refusal":
        return None
    return "".join(b.text for b in response.content if b.type == "text").strip() or None


def model_enabled():
    return _client() is not None


# ---------------------------------------------------------------- helpers
def excerpt(text, question, words=75):
    """The run of whole sentences that best matches the question, about `words` long."""
    sentences = [x.strip() for x in re.split(r"(?<=[.!?])\s+", text) if x.strip()]
    if len(text.split()) <= words or len(sentences) < 2:
        return text
    q = set(tokens(question))
    best, best_run = -1, sentences[:1]
    for start in range(len(sentences)):
        run, length = [], 0
        for sent in sentences[start:]:
            if run and length + len(sent.split()) > words:
                break
            run.append(sent); length += len(sent.split())
        score = sum(1 for w in tokens(" ".join(run)) if w in q)
        if score > best:
            best, best_run = score, run
    first = sentences.index(best_run[0])
    last = first + len(best_run)
    return ("... " if first else "") + " ".join(best_run) + (" ..." if last < len(sentences) else "")


def best_sentences(text, question, limit=2):
    """The sentences of a passage that best match the question, in their original order.

    Words the question shares with only one sentence count for more than
    words that appear everywhere in the passage.
    """
    q = set(tokens(question))
    sentences = [x.strip() for x in re.split(r"(?<=[.!?])\s+", text) if x.strip()]
    sets = [set(tokens(x)) for x in sentences]
    df = {w: sum(1 for st in sets if w in st) for w in q}
    scores = [sum(1 / df[w] for w in q & st) for st in sets]
    ranked = sorted(range(len(sentences)), key=lambda i: -scores[i])
    keep = sorted(i for i in ranked[:limit] if scores[i] > 0)
    return " ".join(sentences[i] for i in keep) or sentences[0]


def human_join(items):
    items = list(items)
    if len(items) <= 1:
        return "".join(items)
    return ", ".join(items[:-1]) + " and " + items[-1]


def sources_of(hits):
    seen, out = set(), []
    for h in hits:
        d = h["document"]
        if d.pk not in seen:
            seen.add(d.pk)
            out.append(d)
    return out


def passages_block(hits):
    return "\n\n".join(
        f'<passage source="{h["document"].title}">\n{h["chunk"].chunk_text}\n</passage>' for h in hits
    )


class AIAssistant:
    source_type = None

    def answer(self, question, history=None):
        raise NotImplementedError


# ---------------------------------------------------------------- study assistant
STUDY_SYSTEM = """You are the MIU Connect study assistant for the Faculty of Computing, Mewar International University, Nigeria.
You help students understand their course. You answer only from the course passages provided in the user turn.

How to answer:
- Explain in plain English, as a patient tutor would. Keep it short: a few sentences or a short list.
- Name the material you used, by its title, at the end in one line that starts "From:".
- If the passages do not cover the question, say so and suggest the student asks their lecturer. Do not use outside knowledge.
- End with one question that checks the student's understanding, when it fits.

Academic integrity:
- If the question is, or is part of, a posted assignment (the assignment titles are listed), do not give the answer or write the work.
  Give hints, point to the relevant idea in the notes, and ask a guiding question instead.
- Never write a complete essay, program or worked solution for assessed work."""


class StudyAssistant(AIAssistant):
    source_type = Document.SourceType.COURSE_MATERIAL

    def __init__(self, offering):
        self.offering = offering

    def matching_assignment(self, question):
        """The posted assignment this question copies, if any.

        A question counts as an assignment question when most of the words in
        an assignment's title appear in it, so a general question that only
        shares one word with a title still gets a normal answer.
        """
        q = set(tokens(question))
        best, best_share = None, 0.0
        for a in self.offering.assignments.all():
            title = set(tokens(a.title))
            if not title:
                continue
            share = len(title & q) / len(title)
            if share > best_share:
                best, best_share = a, share
        return best if best_share >= 0.6 else None

    def answer(self, question, history=None):
        hits = RetrievalService.search(question, offering=self.offering, source_type=self.source_type, k=5)
        assignment = self.matching_assignment(question)
        result = {"sources": sources_of(hits), "assignment": assignment, "mode": "offline", "text": ""}

        if hits:
            titles = ", ".join(a.title for a in self.offering.assignments.all()) or "none"
            prompt = (
                f"Course: {self.offering.course.course_code} {self.offering.course.title}\n"
                f"Posted assignments: {titles}\n"
                + (f"This question appears to match the assignment '{assignment.title}'. Guide, do not answer.\n" if assignment else "")
                + f"\n{passages_block(hits)}\n\nStudent's question: {question}"
            )
            messages = [*(history or [])[-6:], {"role": "user", "content": prompt}]
            text = call_model(STUDY_SYSTEM, messages, max_tokens=1500)
            if text:
                result.update(text=text, mode="claude")
                return result

        result["text"] = self._offline(question, hits, assignment)
        return result

    def _offline(self, question, hits, assignment):
        if not hits:
            return (
                "I couldn't find this in the materials your lecturer has uploaded for "
                f"{self.offering.course.course_code}. Try other words, or ask "
                f"{self.offering.lecturer.user.full_name} in the course channel."
            )
        lead = hits[0]
        lines = []
        if assignment:
            lines.append(
                f"This looks like part of **{assignment.title}**, so I won't give the answer. "
                "Here is the part of your notes to start from:"
            )
        else:
            lines.append("Here is what your notes say:")
        lines.append(f"> {excerpt(lead['chunk'].chunk_text, question)}")
        if len(hits) > 1 and hits[1]["document"].pk != lead["document"].pk:
            lines.append(f"There is more in *{hits[1]['document'].title}*:")
            lines.append(f"> {excerpt(hits[1]['chunk'].chunk_text, question, 40)}")
        key = next((t for t in tokens(question) if len(t) > 4), None)
        if assignment:
            lines.append("Before you write anything, can you explain the idea above in one sentence of your own?")
        elif key:
            lines.append("Check yourself: can you explain this to a classmate in two sentences, without the notes open?")
        return "\n\n".join(lines)

    # Practice quizzes (Roediger & Karpicke, 2006)
    QUIZ_SCHEMA = {
        "type": "object",
        "properties": {
            "questions": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "question": {"type": "string"},
                        "options": {"type": "array", "items": {"type": "string"}},
                        "answer_index": {"type": "integer"},
                        "source": {"type": "string"},
                        "explanation": {"type": "string"},
                    },
                    "required": ["question", "options", "answer_index", "source", "explanation"],
                    "additionalProperties": False,
                },
            }
        },
        "required": ["questions"],
        "additionalProperties": False,
    }

    def make_quiz(self, topic="", count=5):
        query = topic or self.offering.course.title
        hits = RetrievalService.search(query, offering=self.offering, source_type=self.source_type, k=8, min_score=0.0)
        if not hits:
            hits = [
                {"chunk": c, "document": c.document, "score": 0}
                for c in self._all_chunks()[:8]
            ]
        if not hits:
            return {"questions": [], "mode": "offline"}
        prompt = (
            f"Write {count} multiple-choice questions, four options each, for revision in "
            f"{self.offering.course.course_code}. Use only these passages. Topic: {topic or 'any'}.\n\n{passages_block(hits)}"
        )
        text = call_model(
            "You write short, fair revision quizzes from course notes. Each question tests one idea from the passages. "
            "The explanation is one sentence that points back to the notes. 'source' is the passage's source title.",
            [{"role": "user", "content": prompt}],
            schema=self.QUIZ_SCHEMA,
            max_tokens=3000,
        )
        if text:
            try:
                data = json.loads(text)
                return {"questions": data["questions"][:count], "mode": "claude"}
            except (ValueError, KeyError):
                pass
        return {"questions": self._offline_quiz(hits, count), "mode": "offline"}

    def _all_chunks(self):
        from .models import DocumentChunk

        return list(DocumentChunk.objects.filter(document__offering=self.offering).select_related("document"))

    def _offline_quiz(self, hits, count):
        """Fill-in-the-gap questions built from definitions in the notes."""
        rng = random.Random(f"{self.offering.pk}:{len(hits)}")
        definition = re.compile(r"([A-Z][A-Za-z\- ]{2,40}?) (?:is|are|means|refers to) ([^.]{25,180})\.")
        found = []
        for h in hits:
            for term, rest in definition.findall(h["chunk"].chunk_text):
                term = term.strip()
                if 1 <= len(term.split()) <= 4:
                    found.append((term, rest.strip(), h["document"].title))
        unique = []
        for t in found:
            if t[0].lower() not in {u[0].lower() for u in unique}:
                unique.append(t)
        terms = [t[0] for t in unique]
        questions = []
        for term, rest, title in unique[:count]:
            wrong = [t for t in terms if t != term]
            rng.shuffle(wrong)
            options = [term, *wrong[:3]]
            if len(options) < 2:
                continue
            rng.shuffle(options)
            questions.append(
                {
                    "question": f"Which term matches this description: “{rest[0].upper() + rest[1:]}”?",
                    "options": options,
                    "answer_index": options.index(term),
                    "source": title,
                    "explanation": f"{term} {('are' if term.endswith('s') else 'is')} {rest}.",
                }
            )
        return questions


# ---------------------------------------------------------------- receptionist
RECEPTION_SYSTEM = """You are the after-hours desk for the Faculty of Computing, Mewar International University, Nigeria, on the MIU Connect public page.
You speak to parents, visitors and members of the public.

Rules:
- Answer only from the approved faculty information in the user turn. Be brief, polite and specific: dates, amounts, offices, hours.
- Never discuss, confirm or guess anything about a particular student: results, fees paid, attendance, discipline or whereabouts.
- If the information does not answer the question, reply with exactly the word HANDOVER and nothing else.
- Do not invent phone numbers, names, dates or amounts."""

PRIVATE_PATTERNS = [
    r"\bmy (son|daughter|ward|child|brother|sister|nephew|niece)'?s?\b.*\b(result|grade|score|fee|balance|paid|attendance|cgpa|gpa)",
    r"\b(result|grade|score|balance|attendance|cgpa|gpa)s? (of|for) [A-Z]",
    r"MIU/\d{2}/",
    r"\bhas (he|she) paid\b",
    r"\b(is|was) (he|she) (in class|present|absent)\b",
]


class Receptionist(AIAssistant):
    source_type = Document.SourceType.KNOWLEDGE_BASE

    @staticmethod
    def asks_for_student_record(question):
        return any(re.search(p, question, re.I) for p in PRIVATE_PATTERNS)

    def answer(self, question, history=None):
        if self.asks_for_student_record(question):
            return {
                "kind": "private",
                "text": (
                    "I can't share anything about a particular student's records here. "
                    "Leave your name and phone number and the right office will call you back "
                    "after checking who you are."
                ),
                "sources": [],
                "mode": "rule",
            }
        hits = RetrievalService.search(question, source_type=self.source_type, k=4, min_score=0.12)
        if not hits:
            return self.handover()
        messages = [
            *(history or [])[-6:],
            {"role": "user", "content": f"Approved faculty information:\n\n{passages_block(hits)}\n\nQuestion: {question}"},
        ]
        text = call_model(RECEPTION_SYSTEM, messages, max_tokens=800)
        if text == "HANDOVER":
            return self.handover()
        if text:
            return {"kind": "answer", "text": text, "sources": sources_of(hits), "mode": "claude"}
        return {
            "kind": "answer",
            "text": best_sentences(hits[0]["chunk"].chunk_text, question),
            "sources": sources_of(hits[:1]),
            "mode": "offline",
        }

    @staticmethod
    def handover():
        return {
            "kind": "handover",
            "text": (
                "I don't have approved information on that yet. Leave your name and phone number "
                "and a member of staff will call you back."
            ),
            "sources": [],
            "mode": "rule",
        }


# ---------------------------------------------------------------- admissions advisor
# Sample programme catalogue for the demo. Admissions staff keep the real one.
PROGRAMMES = [
    {
        "name": "B.Sc. Software Engineering",
        "covers": "designing, building and testing large software systems, team projects and software project management",
        "careers": "software developer, QA engineer, product engineer",
        "interests": {"building apps", "programming", "design", "teamwork", "startups"},
        "olevel_core": {"English", "Mathematics", "Physics"},
        "olevel_other": {"Chemistry", "Further Mathematics", "Biology", "Economics", "Geography", "Computer Studies"},
        "utme": "English, Mathematics, Physics and one of Chemistry, Biology or Economics",
    },
    {
        "name": "B.Sc. Computer Science",
        "covers": "algorithms, programming, theory of computation, artificial intelligence and data",
        "careers": "software engineer, data scientist, researcher",
        "interests": {"programming", "mathematics", "puzzles", "artificial intelligence", "data"},
        "olevel_core": {"English", "Mathematics", "Physics"},
        "olevel_other": {"Chemistry", "Further Mathematics", "Biology", "Economics", "Geography", "Computer Studies"},
        "utme": "English, Mathematics, Physics and one of Chemistry, Biology or Economics",
    },
    {
        "name": "B.Sc. Cyber Security",
        "covers": "network security, cryptography, digital forensics and ethical hacking",
        "careers": "security analyst, penetration tester, forensic investigator",
        "interests": {"security", "networks", "puzzles", "investigation"},
        "olevel_core": {"English", "Mathematics", "Physics"},
        "olevel_other": {"Chemistry", "Further Mathematics", "Biology", "Economics", "Computer Studies"},
        "utme": "English, Mathematics, Physics and one of Chemistry, Biology or Economics",
    },
    {
        "name": "B.Sc. Information Technology",
        "covers": "networks, databases, web systems and IT support for organisations",
        "careers": "systems administrator, IT officer, web developer",
        "interests": {"networks", "helping people", "business", "web", "data"},
        "olevel_core": {"English", "Mathematics"},
        "olevel_other": {"Physics", "Economics", "Chemistry", "Geography", "Commerce", "Computer Studies"},
        "utme": "English, Mathematics and any two of Physics, Economics, Chemistry or Geography",
    },
]

INTERESTS = sorted({i for p in PROGRAMMES for i in p["interests"]})
SUBJECTS = sorted({"English", "Mathematics", "Physics", "Chemistry", "Biology", "Further Mathematics",
                   "Economics", "Geography", "Commerce", "Computer Studies", "Government", "Literature"})


class AdmissionsAdvisor(AIAssistant):
    source_type = Document.SourceType.KNOWLEDGE_BASE

    @staticmethod
    def check_requirements(programme, credits):
        missing = sorted(programme["olevel_core"] - credits)
        others = len(credits & programme["olevel_other"])
        needed_others = max(0, 5 - len(programme["olevel_core"]))
        short = max(0, needed_others - others)
        return missing, short

    def recommend_courses(self, interests, credits, goal=""):
        interests, credits = set(interests), set(credits)
        ranked = []
        for p in PROGRAMMES:
            fit = len(interests & p["interests"])
            missing, short = self.check_requirements(p, credits)
            ranked.append((fit, -len(missing) - short, p, missing, short))
        ranked.sort(key=lambda r: (r[0], r[1]), reverse=True)
        picks = []
        for fit, _, p, missing, short in ranked[:3]:
            matched = sorted(interests & p["interests"])
            if missing or short:
                meets = "Not yet. " + " ".join(
                    filter(None, [
                        f"You need a credit in {', '.join(missing)}." if missing else "",
                        f"You need {short} more credit{'s' if short > 1 else ''} from {', '.join(sorted(p['olevel_other']))}." if short else "",
                    ])
                )
            else:
                meets = "Yes, on the subjects you listed."
            picks.append(
                {
                    "programme": p,
                    "why": (
                        f"It fits your interest in {human_join(matched)}." if matched
                        else "It is a close match to the other programmes, so it is worth comparing."
                    ),
                    "meets": meets,
                    "eligible": not missing and not short,
                }
            )
        summary = self._summary(picks, interests, goal)
        return {"picks": picks, "summary": summary["text"], "mode": summary["mode"]}

    def _summary(self, picks, interests, goal):
        facts = "\n".join(
            f"- {p['programme']['name']}: covers {p['programme']['covers']}; careers: {p['programme']['careers']}; "
            f"meets entry requirements: {p['meets']}"
            for p in picks
        )
        text = call_model(
            "You are the admissions advisor of the Faculty of Computing, Mewar International University, Nigeria. "
            "Using only the facts given, write three or four warm, plain sentences to an applicant comparing the "
            "recommended programmes. Say plainly where they do not yet meet requirements. You recommend; the "
            "University decides admission.",
            [{"role": "user", "content": f"Interests: {', '.join(sorted(interests)) or 'not given'}\nGoal: {goal or 'not given'}\n\n{facts}"}],
            max_tokens=600,
        )
        if text:
            return {"text": text, "mode": "claude"}
        top = picks[0]
        line = f"From what you told me, {top['programme']['name']} is the closest fit. {top['why']}"
        if not top["eligible"]:
            line += " You don't meet its entry requirements yet, so check the note under it."
        return {"text": line + " Admission itself is decided by the University.", "mode": "offline"}
