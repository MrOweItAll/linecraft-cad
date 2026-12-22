"""Independently measure a production PDF without importing Linecraft."""
import argparse
import json
import math
from datetime import datetime, timezone
from pathlib import Path
import fitz

MM = 25.4 / 72


def near(actual, expected, tolerance=.05):
    assert math.isfinite(actual) and abs(actual - expected) <= tolerance, (actual, expected, tolerance)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pdf', type=Path, required=True)
    parser.add_argument('--receipt', type=Path, required=True)
    parser.add_argument('--width-mm', type=float, required=True)
    parser.add_argument('--height-mm', type=float, required=True)
    parser.add_argument('--line-mm', type=float, required=True)
    args = parser.parse_args()
    assert not args.receipt.exists(), 'Choose a new receipt path.'
    pdf = fitz.open(args.pdf)
    report = {
        'framework': 'Independent production PDF page and vector length audit',
        'startedAt': datetime.now(timezone.utc).isoformat(),
        'pyMuPDFVersion': fitz.VersionBind,
        'tests': [],
    }

    def check(name, fn):
        try:
            detail = fn()
            report['tests'].append({'name': name, 'status': 'passed', **({'details': detail} if detail is not None else {})})
            print('PASS ' + name)
        except Exception as error:
            report['tests'].append({'name': name, 'status': 'failed', 'error': repr(error)})
            print('FAIL ' + name + ': ' + str(error))

    def page_box():
        assert len(pdf) == 1
        page = pdf[0]
        near(page.rect.width * MM, args.width_mm, .3)
        near(page.rect.height * MM, args.height_mm, .3)
        assert not page.get_images()
        return {'widthMm': page.rect.width * MM, 'heightMm': page.rect.height * MM}

    def longest_line():
        lengths = []
        for drawing in pdf[0].get_drawings():
            if drawing['type'] not in ('s', 'fs'):
                continue
            for item in drawing['items']:
                if item[0] == 'l':
                    a = tuple(v * MM for v in item[1])
                    b = tuple(v * MM for v in item[2])
                    lengths.append(math.dist(a, b))
        assert lengths, 'The PDF contains no independent vector line segments.'
        actual = max(lengths)
        near(actual, args.line_mm)
        return {'longestLineMm': actual, 'expectedMm': args.line_mm, 'segments': len(lengths)}

    check('Actual PDF page matches the declared physical sheet', page_box)
    check('Actual PDF vector length matches the declared model line at plot scale', longest_line)
    report['passed'] = sum(row['status'] == 'passed' for row in report['tests'])
    report['failed'] = sum(row['status'] == 'failed' for row in report['tests'])
    report['total'] = len(report['tests'])
    report['status'] = 'passed' if report['failed'] == 0 else 'failed'
    args.receipt.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    if report['failed']:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
