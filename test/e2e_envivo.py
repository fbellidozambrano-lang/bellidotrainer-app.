# Recorrido en tamaño iPhone (modo local): el coach ve el entreno en vivo con más datos y lo ajusta;
# el teléfono del asesorado recibe los cambios sin perder lo que ya anotó.
import os, sys, json, uuid, datetime, re
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:4173')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/claude-0/shots-envivo'
os.makedirs(OUT, exist_ok=True)
errs = []
U = lambda: str(uuid.uuid4())
hoy = datetime.date.today()
def shot(pg, n, full=False): pg.wait_for_timeout(350); pg.screenshot(path=f'{OUT}/{n}.png', full_page=full)
ej = lambda n, g, c='', s=3: {'id': U(), 'ejercicio': n, 'grupo': g, 'tipo': 'reps', 'series': s, 'repMin': 8, 'repMax': 12, 'segundos': 40, 'descanso': 5, 'rpe': 8, 'pesoSugerido': c, 'nota': '', 'video': ''}
a = {'id': U(), 'nombre': 'Brian Prueba', 'objetivo': 'Hipertrofia', 'nivel': 'Intermedio', 'token': 'tokenvivo0000000000000001', 'datos': {'sexo': 'M'}, 'sinCodigo': True}
sq, cf = ej('Sentadilla', 'Cuádriceps', '80 kg'), ej('Curl femoral sentado', 'Isquiotibiales', '60 kg')
dia = {'id': U(), 'nombre': 'Piernas 1', 'ejercicios': [sq, cf]}
pr = {'id': U(), 'asesoradoId': a['id'], 'nombre': 'Rutina 4 días', 'orden': 0, 'nota': '', 'dias': [dia]}
def ses(dias, s1, s2):
    return {'id': U(), 'asesoradoId': a['id'], 'programaId': pr['id'], 'programaNombre': pr['nombre'], 'dia': 'Piernas 1', 'fecha': (hoy - datetime.timedelta(days=dias)).isoformat(), 'minutos': 50, 'origen': 'asesorado',
            'series': [{'ejercicio': 'Sentadilla', 'grupo': 'Cuádriceps', 'serie': i + 1, 'peso': p, 'reps': r, 'rpe': 8} for i, (p, r) in enumerate(s1)] + [{'ejercicio': 'Curl femoral sentado', 'grupo': 'Isquiotibiales', 'serie': i + 1, 'peso': p, 'reps': r, 'rpe': 9} for i, (p, r) in enumerate(s2)]}
DATA = {'asesorados': [a], 'programas': [pr], 'biblioteca': [], 'plantillas': [], 'controles': [],
        'sesiones': [ses(4, [(80, 8), (80, 8), (80, 7)], [(60, 12), (60, 11)]), ses(11, [(85, 6), (80, 8)], [(55, 12)])]}
local = lambda pg: json.loads(pg.evaluate("localStorage.getItem('bt:v9:local')"))

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    ctx.route('**/config.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body='window.BT_CONFIG={};'))
    ctx.add_init_script("if (!localStorage.getItem('e2e-sembrado')) { localStorage.clear(); localStorage.setItem('bt:v9:local', " + json.dumps(json.dumps(DATA)) + "); localStorage.setItem('e2e-sembrado', '1'); }")

    # ---------- el asesorado entrena y marca una serie ----------
    at = ctx.new_page(); at.on('pageerror', lambda e: errs.append('atleta: ' + str(e)))
    at.goto(f"{BASE}/?a={a['token']}"); at.wait_for_timeout(1000)
    at.locator('.hero-dia').click(); at.wait_for_timeout(800)
    art = lambda n: at.locator('article.ent', has_text=re.compile(n, re.I))
    assert art('Sentadilla').locator('.set').count() == 3
    art('Sentadilla').locator('.hecho').first.click(); at.wait_for_timeout(3500)  # el avance viaja a los 2,5 s

    # ---------- el coach lo ve con la vez pasada y sus marcas ----------
    c = ctx.new_page(); c.on('pageerror', lambda e: errs.append('coach: ' + str(e)))
    c.goto(BASE + '/#/envivo'); c.wait_for_timeout(1200)
    card = c.locator('.vivo').first; t = card.inner_text().lower()
    assert 'brian prueba' in t and 'la vez pasada' in t and 'mejor serie' in t and 'mayor peso' in t and '1rm estimado' in t, t[:900]
    ejSq = card.locator('.vivo-ej', has_text=re.compile('sentadilla', re.I)); ts = ejSq.inner_text()
    assert re.search(r'85\s*kg\s*×\s*6', ts) and '102' in ts, ts  # mejor serie 85 × 6 → 1RM estimado 102 kg; la vez pasada 80 × 8
    it = ejSq.locator('.intens').inner_text(); assert 'INTENSIDAD' in it.upper() and '78' in it and 'sugerida 78%' in it, it  # 80 kg de un 1RM de 102 kg = 78,4 %
    assert ejSq.locator('.pct-rm').count() >= 4, 'cada serie con su % del 1RM'
    shot(c, '01_coach_en_vivo', True)

    # ---------- ajustar: 4 series y 85 kg, solo para hoy ----------
    ejSq.get_by_role('button', name='Ajustar Sentadilla').click(); c.wait_for_timeout(400)
    h = c.locator('.hoja').last; assert 'Editar ejercicio' in h.inner_text()
    h.locator('input.in.num').first.fill('4'); h.get_by_placeholder('22,5 kg · banda verde').fill('85 kg')
    shot(c, '02_coach_ajusta')
    h.locator('.hoja-acc .btn.oro').click(); c.wait_for_timeout(300)
    assert '¿Dónde va el cambio?' in c.locator('.hoja').last.inner_text()
    shot(c, '03_donde')
    c.get_by_role('button', name='Solo en este entreno').click(); c.wait_for_timeout(800)
    p = local(c); v = next(x for x in p['permisos'] if x['asesoradoId'] == a['id'] and not x.get('usado'))
    assert v['ajustes']['ejercicios'][sq['id']] == {'series': 4, 'pesoSugerido': '85 kg'}, v['ajustes']
    assert next(x for x in p['programas'] if x['id'] == pr['id'])['dias'][0]['ejercicios'][0]['series'] == 3, 'solo hoy: la rutina no cambia'
    assert 'enviados' in c.locator('.vivo-sync').inner_text().lower()

    # ---------- el asesorado lo recibe sin perder la serie marcada ----------
    at.locator('article.ent', has_text=re.compile('sentadilla', re.I)).locator('.set').nth(3).wait_for(timeout=15000)
    s = art('Sentadilla')
    assert s.locator('.set').count() == 4 and s.locator('.hecho.on').count() == 1, 'la serie hecha se queda'
    assert s.locator('.ajustado').count() == 1 and '85 kg' in s.inner_text()
    assert s.locator('.set').nth(1).locator('input').first.input_value() == '85', 'las que no tocó toman el peso nuevo'
    shot(at, '04_atleta_recibe')

    # ---------- el coach ve que ya le llegó ----------
    c.locator('.vivo-sync.ok').wait_for(timeout=25000)
    shot(c, '05_coach_llego')

    # ---------- agregar un ejercicio, también en su rutina ----------
    c.get_by_role('button', name='Agregar ejercicio a su entreno').click(); c.wait_for_timeout(400)
    h = c.locator('.hoja').last; h.locator('input.in').first.fill('Zancadas con mancuernas'); c.wait_for_timeout(150)
    h.locator('.hoja-acc .btn.oro').click(); c.wait_for_timeout(300)
    c.get_by_role('button', name='En este entreno y en su rutina').click(); c.wait_for_timeout(800)
    assert any(e['ejercicio'] == 'Zancadas con mancuernas' for e in next(x for x in local(c)['programas'] if x['id'] == pr['id'])['dias'][0]['ejercicios']), 'quedó en su rutina'
    art('Zancadas con mancuernas').wait_for(timeout=15000)
    assert art('Zancadas con mancuernas').locator('.set').count() == 3

    # ---------- cambiar el ejercicio con una serie ya hecha: lo hecho se queda, sigue con el nuevo ----------
    c.locator('.vivo-ej', has_text=re.compile('sentadilla', re.I)).get_by_role('button', name='Ajustar Sentadilla').click(); c.wait_for_timeout(400)
    h = c.locator('.hoja').last; h.locator('input.in').first.fill('Prensa 45°'); c.wait_for_timeout(150)
    h.locator('.hoja-acc .btn.oro').click(); c.wait_for_timeout(300)
    c.get_by_role('button', name='Solo en este entreno').click(); c.wait_for_timeout(800)
    art('Prensa 45°').wait_for(timeout=15000); at.wait_for_timeout(400)
    assert art('Sentadilla').locator('.set').count() == 1 and art('Sentadilla').locator('.hecho.on').count() == 1, art('Sentadilla').inner_text()[:300]
    assert art('Prensa 45°').locator('.set').count() == 3, 'sigue con las 3 que faltaban'
    shot(at, '06_atleta_cambio_ejercicio')

    # ---------- envía y todo queda en la sesión ----------
    art('Prensa 45°').locator('.hecho').first.click(); at.wait_for_timeout(200)
    at.get_by_role('button', name=re.compile('Enviar a Coach')).last.click(); at.wait_for_timeout(1200)
    assert at.get_by_role('button', name='Listo').count() == 1, 'muestra el resumen'
    # ya está en la base sin tocar Listo
    s = [x for x in local(at)['sesiones'] if x['asesoradoId'] == a['id'] and x['fecha'] == hoy.isoformat()][0]
    nombres = [x['ejercicio'] for x in s['series']]
    assert nombres == ['Sentadilla', 'Prensa 45°'], nombres
    shot(at, '07_enviado')
    br.close()

assert not errs, errs
print('e2e en vivo OK')
