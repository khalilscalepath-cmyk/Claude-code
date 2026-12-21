"""RetrievalService (Figure 3.2, Figure 3.6).

The pilot design embeds passages with a sentence-transformer and searches
them with pgvector. The demo uses the same interface with a keyword vector:
each passage is stored as a normalised term-frequency vector, and passages
are ranked by cosine similarity to the question, the same formula as
equation 3.1 in chapter three.
"""

import math
import re
from collections import Counter

from .models import Document, DocumentChunk

STOPWORDS = set(
    """a an and are as at be been but by can could did do does for from had has have how i if in into is it its
    me my of on or our so than that the their them then there these they this to was we were what when where which
    while who why will with would you your about also just more most not only other some such very can't don't
    i'm please tell explain give show want need know""".split()
)
WORD = re.compile(r"[a-z0-9]+")
SYNONYMS = {"exam": "examination", "exams": "examination", "examinations": "examination",
            "fees": "fee", "paid": "pay", "hostels": "hostel"}


def stem(w):
    """A light stemmer so that "offices"/"office", "tests"/"testing" and "fees"/"fee" meet."""
    if len(w) <= 3:
        return w
    if w.endswith("ies") and len(w) > 4:
        return w[:-3] + "y"
    if w.endswith(("sses", "xes", "ches", "shes", "zes")):
        return w[:-2]
    if w.endswith("s") and not w.endswith(("ss", "us", "is")):
        w = w[:-1]
    if w.endswith("ing") and len(w) > 5:
        return w[:-3]
    if w.endswith("ed") and len(w) > 4:
        return w[:-2]
    return w


def tokens(text):
    words = WORD.findall(text.lower())
    out = []
    for w in words:
        if w in STOPWORDS or len(w) < 2:
            continue
        w = SYNONYMS.get(w, w)
        w = stem(w)
        out.append(w)
    return out


def embed(text):
    counts = Counter(tokens(text))
    norm = math.sqrt(sum(v * v for v in counts.values())) or 1.0
    return {k: round(v / norm, 5) for k, v in counts.items()}


def cosine(q, p):
    if len(q) > len(p):
        q, p = p, q
    return sum(v * p.get(k, 0.0) for k, v in q.items())


def split_into_chunks(text, words_per_chunk=110, overlap=25):
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    chunks, current = [], []
    for para in paragraphs:
        words = para.split()
        if current and len(current) + len(words) > words_per_chunk:
            chunks.append(" ".join(current))
            current = current[-overlap:]
        current.extend(words)
    if current:
        chunks.append(" ".join(current))
    return chunks


def index_document(document, text):
    """Split a document into passages and store a vector for each (Document.splitIntoChunks)."""
    document.chunks.all().delete()
    DocumentChunk.objects.bulk_create(
        [DocumentChunk(document=document, chunk_text=c, embedding=embed(c)) for c in split_into_chunks(text)]
    )
    return document.chunks.count()


class RetrievalService:
    @staticmethod
    def search(question, offering=None, source_type=None, k=5, min_score=0.08):
        q = embed(question)
        if not q:
            return []
        chunks = DocumentChunk.objects.select_related("document")
        if offering is not None:
            chunks = chunks.filter(document__offering=offering)
        if source_type:
            chunks = chunks.filter(document__source_type=source_type)
        if source_type == Document.SourceType.KNOWLEDGE_BASE:
            chunks = chunks.filter(document__approved_by__isnull=False)
        # A question that names a document's topic ("levels of testing") should lead with that document.
        qt = set(tokens(question))
        def score(c):
            overlap = len(qt & set(tokens(c.document.title))) / max(1, len(qt))
            return cosine(q, c.embedding) + 0.2 * overlap
        scored = [(score(c), c) for c in chunks]
        scored = [s for s in scored if s[0] >= min_score]
        scored.sort(key=lambda s: s[0], reverse=True)
        return [{"score": round(s, 3), "chunk": c, "document": c.document} for s, c in scored[:k]]
