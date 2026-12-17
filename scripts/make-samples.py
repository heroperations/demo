"""Generates the fictional Alder Bend sample package with the Python standard library only.

Every name, address, quantity, rate and date here is invented. The package keeps the *kinds* of disagreement a real
bid package has (quantities that differ by source, a base item that is an alternate elsewhere, a plan identifier
mismatch, a workbook with a broken reference and blank prices) without copying any real document.

Run from the repository root:  python3 scripts/make-samples.py
Output: public/samples/alder-bend/ (files plus manifest.json). The output is deterministic.
"""
import hashlib
import json
import os
import zipfile

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'samples', 'alder-bend')
MARK = 'FICTIONAL, FOR DEMONSTRATION ONLY. Not a real project, customer or price.'


def esc(text):
    return text.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)')


def build_pdf(pages):
    """pages: list of op lists. Ops: ('t', x, y, size, text) ('l', x1, y1, x2, y2) ('r', x, y, w, h)."""
    objects = []

    def add(body):
        objects.append(body)
        return len(objects)

    add('<< /Type /Catalog /Pages 2 0 R >>')
    add(None)  # pages, filled in below
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>')
    kids = []
    for ops in pages:
        parts = []
        for op in ops:
            if op[0] == 't':
                _, x, y, size, text = op[:5]
                font = '/F2' if len(op) > 5 and op[5] else '/F1'
                parts.append(f'BT {font} {size} Tf {x} {y} Td ({esc(text)}) Tj ET')
            elif op[0] == 'l':
                parts.append(f'{op[1]} {op[2]} m {op[3]} {op[4]} l S')
            elif op[0] == 'r':
                parts.append(f'{op[1]} {op[2]} {op[3]} {op[4]} re S')
        stream = '\n'.join(parts)
        content = add(f'<< /Length {len(stream)} >>\nstream\n{stream}\nendstream')
        page = add(
            f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents {content} 0 R '
            f'/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>'
        )
        kids.append(f'{page} 0 R')
    objects[1] = f'<< /Type /Pages /Kids [{" ".join(kids)}] /Count {len(kids)} >>'
    out = '%PDF-1.4\n'
    offsets = []
    for i, body in enumerate(objects, start=1):
        offsets.append(len(out.encode('latin-1')))
        out += f'{i} 0 obj\n{body}\nendobj\n'
    xref = len(out.encode('latin-1'))
    out += f'xref\n0 {len(objects) + 1}\n0000000000 65535 f \n'
    out += ''.join(f'{o:010d} 00000 n \n' for o in offsets)
    out += f'trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'
    return out.encode('latin-1', 'replace')


def wrap(line, width=92):
    words, rows, row = line.split(' '), [], ''
    for word in words:
        if len(row) + len(word) + 1 > width and row:
            rows.append(row)
            row = word
        else:
            row = f'{row} {word}'.strip()
    rows.append(row)
    return rows


def text_pdf(marker, title, lines):
    """A text document. Returns (pdf bytes, preview lines)."""
    shown = []
    for line in lines:
        shown.extend(wrap(line) if line else [''])
    pages, per_page = [], 46
    chunks = [shown[i : i + per_page] for i in range(0, len(shown), per_page)] or [[]]
    for number, chunk in enumerate(chunks, start=1):
        ops = [('t', 54, 752, 8, MARK), ('t', 54, 724, 15, title, True)]
        y = 700
        for row in chunk:
            ops.append(('t', 54, y, 10, row))
            y -= 14
        ops.append(('t', 54, 30, 8, f'HEROPS-SAMPLE:{marker}   page {number} of {len(chunks)}'))
        pages.append(ops)
    return build_pdf(pages), [title, MARK, ''] + shown


# ---- The fictional project: Alder Bend Estates, Phase 4 (58 lots) ----------------------------------------------
OWNER = 'Alder Bend Land Partners, Ltd.'
SITE = 'Quarry Hill Road, Fenwick Crossing (Marlow County)'

DOCS = []  # filled by add()


def add(doc_id, file, name, kind, revision, data, preview, extra=None):
    path = os.path.join(OUT, file)
    with open(path, 'wb') as handle:
        handle.write(data)
    entry = {
        'id': doc_id,
        'file': file,
        'name': name,
        'kind': kind,
        'revision': revision,
        'marker': f'HEROPS-SAMPLE:{doc_id}',
        'sha256': hashlib.sha256(data).hexdigest(),
        'preview': preview,
    }
    entry.update(extra or {})
    DOCS.append(entry)


def main():
    os.makedirs(OUT, exist_ok=True)

    email = [
        'From: Morgan Ellis <morgan@alderbend.example>',
        'To: Ridgecrest Excavation <requests@ridgecrest.example>',
        'Subject: Alder Bend Phase 4: pricing for the Block B and C pad cut and haul-off',
        'Received: Monday, 7 December 2026',
        '',
        'Hello Ridgecrest team,',
        '',
        f'We are preparing Phase 4 of Alder Bend Estates at {SITE}. Attached are our earthwork bid sheet, two bidder '
        'proposals, a bidder workbook, the preliminary plan sheets, the geotechnical summary and a draft scope of work.',
        '',
        'The first package we would like you to price and schedule is the pad cut and spoil haul-off for Blocks B and C, '
        'about 140 ft by 70 ft and roughly 3 ft deep. Please haul all spoil off site and keep the Quarry Hill Road '
        'entrance open for deliveries. We would like it finished by 22 January.',
        '',
        'Some of the numbers in the attachments do not agree with each other. Please flag anything you cannot reconcile '
        'before you commit to a price.',
        '',
        'Thank you,',
        'Morgan Ellis, Land Development Manager, Alder Bend Land Partners, Ltd.',
        '555-0142',
    ]
    pdf, prev = text_pdf('email', 'Customer request email (printout)', email)
    add('email', '01-customer-request-email.pdf', 'Customer request email (printout)', 'other', 'received 7 Dec 2026', pdf, prev)

    bid_sheet = [
        f'{OWNER}   Alder Bend Estates Phase 4 earthwork bid sheet (rough pricing request)',
        f'Site: {SITE}. 58 lots, about 12 AC. Geotechnical report SRT-5531 (18 Aug 2026). Grading plan CV-2210-A (rev 14 Oct 2026).',
        '',
        'BASE BID',
        '1. Clearing and grubbing, trees, brush and fence, haul off ..... 12 AC',
        '2. Demolition of existing barn, gravel drive and septic ..... 1 LS',
        '3. Pond and ditch demucking, proof-roll and backfill ..... 1 LS',
        '4. Unclassified excavation, including cutting existing stockpiles ..... 8,150 CY',
        '5. Import and place fill (base item), fill in pad areas PI 50 or less ..... 24,600 CY',
        '6. Moisture conditioning, 9 ft deep, full pad plus 5 ft beyond ..... 58 LOT',
        '7. Poly sheeting, 6 to 8 mil, extends 5 ft beyond pad ..... 58 LOT',
        '8. Rough lot grading ..... 58 LOT',
        '9. Final lot grading ..... 58 LOT',
        '',
        'ALTERNATES (unit price only, not in base bid)',
        'A-1 Moisture conditioning, 7 ft deep, Zone I. Zone I/II lot split pending from the geotechnical firm.',
        'A-2 Remove and replace unsuitable fill, per CY. A-3 Test pits, per each.',
        '',
        'NOTES',
        '1. This is a ROUGH / BUDGET pricing request. Quantities are estimates; the contractor shall verify.',
        '2. Street stabilization is NOT in this scope; it is by the paving contractor.',
        '3. Retaining walls, drainage structures and off-site borrow permits are not addressed in this sheet.',
        '4. Pricing includes mobilization, erosion-control upkeep, dust control and construction water.',
        '5. Provide calendar days and list all exclusions and clarifications.',
    ]
    pdf, prev = text_pdf('bid-sheet', 'Owner earthwork bid sheet', bid_sheet)
    add('bid-sheet', '02-owner-earthwork-bid-sheet.pdf', 'Owner earthwork bid sheet', 'bid', 'rev 1', pdf, prev)

    def proposal(tag, letter, exc, imp, mc, notes):
        lines = [
            f'Bidder {letter} (fictional bidder). Proposal to {OWNER} for Alder Bend Estates Phase 4 earthwork.',
            'Line structure follows the owner bid sheet. Unit prices only; quantities are the owner sheet quantities.',
            '',
            f'1. Clearing and grubbing ..... {notes["clr"]} per AC',
            f'4. Unclassified excavation ..... {exc} per CY',
            f'5. Import and place fill ..... {imp} per CY compacted',
            f'6. Moisture conditioning, 9 ft ..... {mc} per LOT',
            '',
            'Exclusions: ' + notes['excl'],
            f'Calendar days: {notes["days"]}.',
        ]
        return text_pdf(tag, f'Bidder {letter} proposal', lines)

    pdf, prev = proposal('proposal-a', 'A', '$6.85', '$18.40', '$5,925.00', {'clr': '$6,700.00', 'excl': 'Street stabilization, testing, off-site borrow permits, walls.', 'days': 150})
    add('proposal-a', '03-bidder-a-proposal.pdf', 'Bidder A proposal', 'bid', 'rev 1', pdf, prev)
    pdf, prev = proposal('proposal-b', 'B', '$7.60', '$16.90', '$6,480.00', {'clr': '$7,150.00', 'excl': 'Street stabilization, testing, dewatering, walls and drainage structures.', 'days': 170})
    add('proposal-b', '04-bidder-b-proposal.pdf', 'Bidder B proposal', 'bid', 'rev 1', pdf, prev)

    xlsx, sheet_rows = build_workbook()
    add('workbook', '05-bidder-workbook.xlsx', 'Bidder workbook (earthwork pricing)', 'bid', 'rev 2', xlsx, sheet_rows)

    scope = [
        f'Scope of work and work order for {OWNER}',
        'Work order WO-4410, Work package WP-2: pad cut and spoil haul-off, Blocks B and C.',
        '',
        'Work: excavate the Block B and C building pad area, about 140 ft by 70 ft, to about 3 ft below existing grade '
        '(about 1,090 CY bank measure). Load and haul all spoil off site. Install erosion control around the work area. '
        'Grade the excavation floor for inspection.',
        'Access: keep the Quarry Hill Road entrance open for deliveries. A utility locate is required before digging.',
        'Required before work starts: confirmed plan revision, soil suitability testing results, permit status.',
        '',
        'Exclusions: street stabilization (paving contractor); retaining walls and drainage structures (builder not '
        'confirmed); off-site borrow permits (not included); materials testing (Owner).',
        'Final operational inspection by the Foreman is required before the package is closed.',
        'Target completion: 22 January 2027.',
    ]
    pdf, prev = text_pdf('scope', 'Scope of work and work order', scope)
    add('scope', '06-scope-of-work-and-work-order.pdf', 'Scope of work and work order WO-4410', 'specification', 'draft 1', pdf, prev)

    for number, ident, date, title, notes in [
        (1, 'CV-2210-A', '14 Oct 2026', 'Grading plan, sheet 1', ['Plan quantity summary (preliminary): excavation about 12,640 CY; import about 35,900 CY compacted.', 'Existing grade shown 3 ft below proposed pad in Blocks B and C.']),
        (2, 'CV-2204-B', '30 Sep 2026', 'Grading detail, sheet 2', ['Pond outfall and swale detail. No wall design or detail is included.', 'Zone I / Zone II lot lines are not drawn on this sheet.']),
    ]:
        pdf, svg, prev = plan_sheet(number, ident, date, title, notes)
        doc_id = f'plan-{number}'
        add(doc_id, f'0{6 + number}-plan-sheet-{number}.pdf', f'{title} ({ident})', 'plan', f'{ident}, {date}, preliminary', pdf, prev, {'image': f'0{6 + number}-plan-sheet-{number}.svg', 'planId': ident})
        with open(os.path.join(OUT, f'0{6 + number}-plan-sheet-{number}.svg'), 'w') as handle:
            handle.write(svg)

    geo = [
        'Geotechnical summary (fictional), Summit Ridge Testing, report SRT-5531, 18 Aug 2026.',
        'High-plasticity clay in the top 10 ft; swell potential up to about 5 percent. No groundwater to 20 ft.',
        'Moisture conditioning: Zone I 7 ft, Zone II 9 ft. Zone lines are not shown on the report figure.',
        'Soil suitability testing of the existing stockpiles has not been done. Street subgrade treatment is not addressed.',
        'Water pressure injection may meet rod refusal in this clay; a test section is recommended.',
    ]
    pdf, prev = text_pdf('geotech', 'Geotechnical summary', geo)
    add('geotech', '09-geotechnical-summary.pdf', 'Geotechnical summary (SRT-5531)', 'specification', 'rev 1', pdf, prev)

    with open(os.path.join(OUT, 'manifest.json'), 'w') as handle:
        json.dump({'package': 'alder-bend', 'notice': MARK, 'documents': DOCS}, handle, indent=2)
        handle.write('\n')
    print(f'wrote {len(DOCS)} documents to {OUT}')


def plan_sheet(number, ident, date, title, notes):
    ops, svg = [], []

    def rect(x, y, w, h):
        ops.append(('r', x, y, w, h))
        svg.append(f'<rect x="{x}" y="{792 - y - h}" width="{w}" height="{h}" fill="none" stroke="#333"/>')

    def line(x1, y1, x2, y2):
        ops.append(('l', x1, y1, x2, y2))
        svg.append(f'<line x1="{x1}" y1="{792 - y1}" x2="{x2}" y2="{792 - y2}" stroke="#333"/>')

    def text(x, y, size, value, bold=False):
        ops.append(('t', x, y, size, value, bold))
        weight = ' font-weight="bold"' if bold else ''
        svg.append(f'<text x="{x}" y="{792 - y}" font-size="{size}" font-family="Helvetica, Arial"{weight}>{value}</text>')

    text(54, 752, 8, MARK)
    text(54, 730, 14, f'{title}. Plan {ident}, {date}', True)
    text(54, 714, 10, 'PRELIMINARY, NOT FOR CONSTRUCTION (fictional drawing)', True)
    rect(54, 330, 504, 360)  # site boundary
    for row in range(4):  # 58 lots drawn as a grid of small rectangles (illustration only)
        for col in range(15):
            if row * 15 + col < 58:
                rect(66 + col * 32, 600 - row * 52, 28, 44)
    for k in range(6):  # a pond drawn as nested lines
        line(100 + k * 6, 360 + k * 4, 220 - k * 6, 360 + k * 4)
    text(100, 345, 9, 'Detention pond (illustration)')
    for i, note in enumerate(notes):
        text(54, 300 - i * 14, 9, note)
    rect(54, 90, 504, 70)  # title block
    text(62, 140, 10, f'Sheet {number}. Engineer: Calder and Voss Engineering (fictional).', True)
    text(62, 122, 10, f'Plan identifier: {ident}. Date: {date}. Status: preliminary.')
    text(62, 104, 8, f'HEROPS-SAMPLE:plan-{number}')
    svg_doc = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 612 792" width="612" height="792">'
        '<rect width="612" height="792" fill="#fff"/>' + ''.join(svg) + '</svg>\n'
    )
    return build_pdf([ops]), svg_doc, [f'{title}. Plan {ident}, {date}', MARK, 'PRELIMINARY, NOT FOR CONSTRUCTION'] + notes


# ---- minimal XLSX (stdlib zipfile) --------------------------------------------------------------------------
def col(letter, row):
    return f'{letter}{row}'


def build_workbook():
    rows = [
        ['Alder Bend Phase 4 earthwork pricing workbook (fictional)', MARK],
        ['Item', 'Description', 'Unit', 'Quantity', 'Unit price', 'Bid price'],
        ['1', 'Clearing and grubbing', 'AC', 12, 6900, '=D3*E3'],
        ['4', 'Unclassified excavation (workbook adds 15 percent)', 'CY', 9370, 7.1, '=D4*E4'],
        ['5', 'Import and place fill (ALTERNATE B-1 in this workbook)', 'CY', 31200, 17.5, '=#REF!*E5'],
        ['6', 'Moisture conditioning, 9 ft', 'LOT', 58, None, '=D6*E6'],
        ['7', 'Poly sheeting', 'LOT', 58, 1180, '=D7*E7'],
        ['8', 'Rough lot grading', 'LOT', 58, None, '=D8*E8'],
        ['A-5', 'Test pits', 'EA', 10, 420, 0],
        ['', 'TOTAL', '', '', '', '=SUM(F3:F9)'],
    ]
    cells = []
    for r, row in enumerate(rows, start=1):
        for c, value in enumerate(row):
            ref = col('ABCDEF'[c], r)
            if value is None or value == '':
                continue
            if isinstance(value, str) and value.startswith('='):
                cells.append(f'<c r="{ref}"><f>{value[1:]}</f></c>')
            elif isinstance(value, (int, float)):
                cells.append(f'<c r="{ref}"><v>{value}</v></c>')
            else:
                safe = value.replace('&', '&amp;').replace('<', '&lt;')
                cells.append(f'<c r="{ref}" t="inlineStr"><is><t>{safe}</t></is></c>')
    by_row = {}
    for cell in cells:
        n = int(''.join(ch for ch in cell.split('"')[1] if ch.isdigit()))
        by_row.setdefault(n, []).append(cell)
    sheet = (
        '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        '<sheetData>' + ''.join(f'<row r="{n}">{"".join(v)}</row>' for n, v in sorted(by_row.items())) + '</sheetData></worksheet>'
    )
    parts = {
        '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
        '_rels/.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
        'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Pricing" sheetId="1" r:id="rId1"/></sheets></workbook>',
        'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
        'xl/worksheets/sheet1.xml': sheet,
        'xl/marker.txt': 'HEROPS-SAMPLE:workbook ' + MARK,
    }
    import io

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w', zipfile.ZIP_DEFLATED) as archive:
        for name, body in parts.items():
            info = zipfile.ZipInfo(name, date_time=(2026, 12, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, body)
    preview = [MARK] + ['  |  '.join('' if v is None else str(v) for v in row) for row in rows]
    return buffer.getvalue(), preview


if __name__ == '__main__':
    main()
