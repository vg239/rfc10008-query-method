#!/usr/bin/env python3
"""Convert pdf/handoff.md to pdf/handoff.docx (mermaid blocks become placeholders)."""
from docx import Document
from docx.shared import Pt
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
src = ROOT / "pdf" / "handoff.md"
out = ROOT / "pdf" / "handoff.docx"

doc = Document()
lines = src.read_text().splitlines()

in_code = False
in_mermaid = False
code_buf = []

for line in lines:
    if line.startswith("```"):
        lang = line[3:].strip()
        if in_code:
            if in_mermaid:
                doc.add_paragraph(
                    "[Diagram: open README on GitHub or handoff.pdf for rendered version]"
                )
                in_mermaid = False
            else:
                p = doc.add_paragraph("\n".join(code_buf))
                for run in p.runs:
                    run.font.name = "Courier New"
                    run.font.size = Pt(9)
            code_buf = []
            in_code = False
        else:
            in_code = True
            in_mermaid = lang == "mermaid"
        continue
    if in_code:
        if not in_mermaid:
            code_buf.append(line)
        continue
    if line.startswith("# "):
        doc.add_heading(line[2:], 0)
    elif line.startswith("## "):
        doc.add_heading(line[3:], 1)
    elif line.startswith("### "):
        doc.add_heading(line[4:], 2)
    elif line.strip() == "---":
        pass
    elif line.strip():
        text = re.sub(r"\[([^\]]+)\]\([^\)]+\)", r"\1", line)
        text = re.sub(r"\*\*([^*]+)\*\*", r"\1", text)
        doc.add_paragraph(text)

doc.save(out)
print(f"Wrote {out}")
