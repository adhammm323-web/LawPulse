"""Text extraction from PDF bytes (PyMuPDF)."""
import pymupdf as fitz


class PdfError(ValueError):
    pass


def extract_text(content: bytes) -> str:
    try:
        doc = fitz.open(stream=content, filetype="pdf")
    except Exception as exc:  # corrupted or not a PDF
        raise PdfError("Corrupted PDF") from exc
    parts = []
    try:
        for page in doc:
            parts.append(page.get_text("text", sort=True))
    finally:
        doc.close()
    return "\n".join(parts).strip()
