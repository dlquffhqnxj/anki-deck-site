"""Keep the scoped device report visible in published release descriptions."""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess

START = '<!-- anki-device-qa:start -->'
END = '<!-- anki-device-qa:end -->'
OVERVIEW_END = '<!-- deck-library-overview:end -->'
PAGE = 'https://dlquffhqnxj.github.io/anki-deck-site/qa.html#device-status'
CHECKS = {'Desktop': '데스크톱', 'iPad': 'iPad', 'iPhone': 'iPhone', 'Android': 'Android', 'SYNC': '기기 간 동기화'}
VERDICTS = {'PASS': 'PASS', 'FAIL': 'FAIL', 'NOT_TESTED': '미확인'}


def render(report):
    if set(report['checks']) != set(CHECKS) or set(report['checks'].values()) - VERDICTS.keys():
        raise ValueError('Invalid device report')
    lines = [START, '### Anki 덱 기기별 검수표', '', f"{report['reported_at']} 사용자 실기기 확인 · 이 릴리스에 포함된 APKG의 실행과 동기화", '',
             '| 확인 항목 | PASS | FAIL | 미확인 |', '| --- | --- | --- | --- |']
    for key, label in CHECKS.items():
        cells = [name if status == report['checks'][key] else '—' for status, name in VERDICTS.items()]
        lines.append('| ' + ' | '.join([label, *cells]) + ' |')
    lines.extend(['', f'[판정 기준과 적용 릴리스]({PAGE})', '',
                  '아래의 제작·검수 내역은 해당 릴리스를 만들 당시의 기록입니다.', END])
    return '\n'.join(lines)


def with_status(body, block):
    body = (body or '').replace('\r\n', '\n')
    if START in body or END in body:
        if body.count(START) != 1 or body.count(END) != 1 or body.index(START) > body.index(END):
            raise ValueError('Malformed device QA block')
        a, tail = body.split(START)
        return a + block + tail.split(END, 1)[1]
    if OVERVIEW_END in body:
        first, rest = body.split(OVERVIEW_END, 1)
        return first + OVERVIEW_END + '\n\n' + block + '\n\n' + rest.lstrip('\n')
    return block + '\n\n' + body


def gh(path, body=None):
    args = ['gh', 'api', path]
    if body is not None:
        args.extend(['--method', 'PATCH', '--input', '-'])
    result = subprocess.run(args, input=json.dumps({'body': body}, ensure_ascii=False) if body is not None else None,
                            text=True, capture_output=True, check=True)
    return json.loads(result.stdout)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('report', type=Path)
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    data = json.loads(args.report.read_text(encoding='utf-8'))
    report = data.get('device_report', data)
    block = render(report)
    repo = os.environ['GITHUB_REPOSITORY']
    prefix = f'https://github.com/{repo}/releases/tag/'
    selected = [r['url'] for r in report['releases'] if r['url'].startswith(prefix)]
    if not selected or len(set(selected)) != len(selected):
        raise ValueError('Missing or duplicate releases for ' + repo)
    for url in selected:
        tag = url[len(prefix):]
        if not re.fullmatch(r'[A-Za-z0-9._-]+', tag):
            raise ValueError('Invalid tag')
        release = gh(f'repos/{repo}/releases/tags/{tag}')
        if release['draft'] or release['html_url'] != url:
            raise ValueError('Unexpected release for ' + tag)
        body = release.get('body') or ''
        expected = with_status(body, block)
        if body.replace('\r\n', '\n') != expected:
            if not args.apply:
                raise ValueError('Release lacks current device report: ' + tag)
            result = gh(f"repos/{repo}/releases/{release['id']}", expected)
            if result['body'].replace('\r\n', '\n') != expected or result['id'] != release['id']:
                raise ValueError('Release readback mismatch: ' + tag)
    print(f'Verified {len(selected)} published releases against the user device report.')


if __name__ == '__main__':
    main()
