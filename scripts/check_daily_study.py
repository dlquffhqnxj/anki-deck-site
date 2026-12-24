"""Validate daily study rooms, published edition hashes and the public-file boundary."""
from collections import Counter
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import subprocess

SITE = Path(__file__).resolve().parents[1]
DAILY = SITE / 'daily'
EMBEDDED = re.compile(rb'(?:UEsDB|JVBERi0)[A-Za-z0-9+/=]{80}|data:[^,"\s]{1,100};base64,[A-Za-z0-9+/=]{60}', re.I)


class Page(HTMLParser):
    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if values.get('id') in {'assets', 'seed-archive', 'questions-pdf', 'answers-pdf', 'exam-builder', 'embedded-records'}:
            raise ValueError('A private payload slot was published')
        if tag in {'a', 'link', 'script', 'img'}:
            url = values.get('href') or values.get('src') or ''
            if url.lower().startswith('data:') or '/releases/download/' in url:
                raise ValueError('Packaged asset link in public room')
            if url and not url.startswith(('#', 'https://')) and not (self.directory / url.split('#')[0].split('?')[0]).exists():
                raise ValueError('Missing public page resource: ' + url)


def validate():
    allowed = {'catalog.js', 'vendor/jszip.min.js', 'vendor/mathjax-tex-svg.js',
               'vendor/JSZip-LICENSE.md', 'vendor/MathJax-LICENSE.txt', 'vendor/pako-LICENSE.txt'}
    for room in ['electrical', 'jlpt']:
        folder = DAILY / room
        for name in ['index.html', 'editions.json', 'study.js', 'style.css']:
            allowed.add(room + '/' + name)
        parser = Page()
        parser.directory = folder
        parser.feed((folder / 'index.html').read_text())
        rows = json.loads((folder / 'editions.json').read_bytes())
        keys, tags = set(), set()
        for row in rows:
            key = row['id']
            tag = row['release']
            web_only = room == 'jlpt' and row.get('webOnly') is True and tag is None
            if key in keys or (not web_only and (not isinstance(tag, str) or tag in tags or not re.fullmatch(r'daily-[a-z0-9.-]+', tag))):
                raise ValueError('Duplicate edition or invalid release tag')
            if row.get('webOnly') is True and not web_only:
                raise ValueError('Web-only edition must be JLPT with no release link')
            keys.add(key)
            if not web_only:
                tags.add(tag)
            expected = 'editions/' + key + '-' + row['revision'] + '.json'
            if row['file'] != expected or not re.fullmatch(r'editions/[a-z0-9.-]+\.json', expected):
                raise ValueError('Invalid edition path')
            raw = (folder / expected).read_bytes()
            data = json.loads(raw)
            if sha256(raw).hexdigest() != row['sha256'] or (data['version'], data['date']) != (row['version'], row['date']):
                raise ValueError('Catalog differs from edition ' + key)
            if room == 'jlpt':
                questions = data['quizzes']['core'] + data['quizzes']['vquiz']
                counts = Counter(q['level'] for q in questions)
                assert key == data['date'] and counts == {'N1':100, 'N2':100, 'N3':100}, key
                answer = 'correct'
            else:
                questions = data['questions']
                assert key == 'day%03d' % data['day'] and row['day'] == data['day'] and row['concepts'] == len(data['concepts']), key
                answer = 'answer'
            assert questions and len({q['id'] for q in questions}) == len(questions) == row['questions'], key
            assert all(len(q['options']) == 4 and q[answer] in range(4) for q in questions), key
        if not keys:
            raise ValueError('Empty edition catalog')
        for f in (folder / 'editions').glob('*.json'):
            if not re.fullmatch(r'(?:day\d{3}|\d{4}-\d{2}-\d{2})-[a-z0-9.-]+\.json', f.name):
                raise ValueError('Invalid archive name ' + f.name)
            allowed.add(f.relative_to(DAILY).as_posix())
        print(room, 'published editions', len(keys))
    grammar = DAILY / 'jlpt' / 'assets' / 'daily-grammar'
    dates = json.loads((grammar / 'dates.json').read_text())
    assert dates and dates == sorted(set(dates))
    allowed.add('jlpt/assets/daily-grammar/dates.json')
    levels = ['N5', 'N4', 'N3', 'N2', 'N1']
    for date in dates:
        assert re.fullmatch(r'\d{4}-\d{2}-\d{2}', date)
        file = grammar / (date + '.json')
        pack = json.loads(file.read_text())
        assert pack['date'] == date and [unit['level'] for unit in pack['levels']] == levels
        assert all(len(unit['quiz']) == 30 for unit in pack['levels'])
        allowed.add(file.relative_to(DAILY).as_posix())
    lessons = []
    for level in levels:
        file = DAILY / 'jlpt' / 'grammar' / (level + '-v1.8.0.json')
        group = json.loads(file.read_text())
        assert group and all(lesson['level'] == level and len(lesson['quiz']) == 20 for lesson in group)
        lessons.extend(group)
        allowed.add(file.relative_to(DAILY).as_posix())
    assert len(lessons) == len({lesson['key'] for lesson in lessons}) == 188
    # V2.4 opt-in only: individually reviewed text assets. The existing public boundary is unchanged.
    v24 = DAILY / 'jlpt'
    v24_files = ['index-v24.html', 'study-v24.js', 'style-v24.css', 'r2-part1.json', 'r2-part2.json']
    for name in v24_files:
        allowed.add('jlpt/' + name)
    parser = Page()
    parser.directory = v24
    parser.feed((v24 / 'index-v24.html').read_text())
    subprocess.run(['node', str(SITE / 'scripts' / 'qa-v24.cjs')], check=True)
    # V2.5 opt-in reviewed text files only; private indexes / registries remain excluded.
    for name in ['index-v25.html','study-v25.js','style-v25.css']:
        allowed.add('jlpt/' + name)
    parser = Page(); parser.directory = v24; parser.feed((v24 / 'index-v25.html').read_text())
    subprocess.run(['node', str(SITE / 'scripts' / 'qa-v25.cjs')], check=True)
    for name in ['index-v26.html','study-v26.js','style-v26.css']:
        allowed.add('jlpt/' + name)
    parser = Page(); parser.directory = v24; parser.feed((v24 / 'index-v26.html').read_text())
    subprocess.run(['node', str(SITE / 'scripts' / 'qa-v26.cjs')], check=True)
    for name in ['index-v27.html','study-v27.js','style-v27.css']:
        allowed.add('jlpt/' + name)
        assert (v24 / name).is_file(), name
    parser = Page(); parser.directory = v24; parser.feed((v24 / 'index-v27.html').read_text())
    subprocess.run(['node', str(SITE / 'scripts' / 'qa-v27.cjs')], check=True)
    for f in DAILY.rglob('*'):
        if f.is_file() and (f.relative_to(DAILY).as_posix() not in allowed or EMBEDDED.search(f.read_bytes())):
            raise ValueError('Unexpected public file or embedded download: ' + str(f))

    # Version previews are outside the study rooms and use rendered screens.
    for preview in sorted((SITE / 'previews').glob('daily-*')):
        parser = Page()
        parser.directory = preview
        parser.feed((preview / 'index.html').read_text(encoding='utf-8'))
        for file in preview.rglob('*'):
            if not file.is_file():
                continue
            raw = file.read_bytes()
            if file.suffix in {'.html', '.css', '.js'} and not EMBEDDED.search(raw):
                continue
            if file.suffix in {'.jpg', '.jpeg'} and raw.startswith(bytes.fromhex('FFD8FF')) and raw.endswith(bytes.fromhex('FFD9')):
                continue
            if file.suffix == '.png' and raw.startswith(bytes.fromhex('89504E470D0A1A0A')):
                continue
            if file.suffix == '.webp' and raw[:4] == b'RIFF' and raw[8:12] == b'WEBP':
                continue
            raise ValueError('Unexpected file or embedded download in daily preview: ' + str(file))


if __name__ == '__main__':
    validate()

