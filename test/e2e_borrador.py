# Recorrido en tamaño iPhone (modo local): un entreno que quedó abierto días atrás no revive con su fecha vieja.
# Sin series anotadas se empieza de cero con la fecha de hoy; con series anotadas se pregunta qué hacer.
import os, sys, json, uuid, datetime, time
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:4173')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/claude-0/shots-borrador'
os.makedirs(OUT, exist_ok=True)
errs = []
U = lambda: str(uuid.uuid4())
hoy = datetime.date.today(); viejo = (hoy - datetime.timedelta(days=6)).isoformat()
def shot(pg, n): pg.wait_for_timeout(400); pg.screenshot(path=f'{OUT}/{n}.png')

a = {'id': U(), 'nombre': 'Gabo Prueba', 'token': 'tokborrador000000000gabo', 'datos': {}, 'sinCodigo': True}
EJ = lambda n, g: {'id': U(), 'ejercicio': n, 'grupo': g, 'tipo': 'reps', 'series': 2, 'repMin': 8, 'repMax': 12, 'segundos': 40, 'descanso': 5, 'rpe': 8, 'pesoSugerido': '', 'repsSugeridas': '', 'nota': ''}
d1 = {'id': U(), 'nombre': 'Lower 1', 'ejercicios': [EJ('Sentadilla', 'Cuádriceps')]}
d2 = {'id': U(), 'nombre': 'Upper 1', 'ejercicios': [EJ('Press banca', 'Pecho')]}
p = {'id': U(), 'asesoradoId': a['id'], 'nombre': 'Plan 2 días', 'orden': 0, 'visible': True, 'nota': '', 'dias': [d1, d2]}
DATA = {'asesorados': [a], 'programas': [p], 'sesiones': [], 'biblioteca': [], 'plantillas': [], 'controles': []}
t0 = int((time.time() - 6 * 86400) * 1000)
fila = lambda **k: {'peso': '60', 'reps': '8', 'rpe': '', **k}
# Lower 1: lo abrió hace 6 días y salió sin hacer nada. Upper 1: anotó una serie hace 6 días y no envió.
B1 = {'reg': {d1['ejercicios'][0]['id']: [fila(), fila()]}, 'notas': {}, 'inicio': t0, 'fecha': viejo, 'esq': {}, 't': t0}
B2 = {'reg': {d2['ejercicios'][0]['id']: [fila(hecha=True), fila()]}, 'notas': {}, 'inicio': t0, 'fecha': viejo, 'esq': {}, 't': t0 + 600000}
k1 = f"bt:borrador:a:{a['token']}:{p['id']}:{d1['id']}"; k2 = f"bt:borrador:a:{a['token']}:{p['id']}:{d2['id']}"
local = lambda pg: json.loads(pg.evaluate("localStorage.getItem('bt:v9:local')"))

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    ctx.route('**/config.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body='window.BT_CONFIG={};'))
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + '/'); pg.evaluate("([d, k1, b1, k2, b2]) => { localStorage.clear(); localStorage.setItem('bt:v9:local', JSON.stringify(d)); localStorage.setItem(k1, JSON.stringify(b1)); localStorage.setItem(k2, JSON.stringify(b2)); }", [DATA, k1, B1, k2, B2])
    pg.goto(f"{BASE}/?a={a['token']}"); pg.wait_for_timeout(900)
    if pg.get_by_role('alertdialog').count(): pg.get_by_role('button', name='Entendido').click()
    abrir = lambda nombre: (pg.locator('.losa', has_text='Rutinas').click(), pg.wait_for_timeout(300), pg.locator('.prog').first.click(), pg.wait_for_timeout(300),
                            pg.locator('.dia-card', has_text=nombre).first.click(), pg.wait_for_timeout(800))

    # ---------- abierto sin series hace 6 días: arranca de cero y se envía con la fecha de hoy ----------
    abrir('Lower 1')
    assert pg.locator('.borrador-viejo').count() == 0, 'sin series no pregunta'
    assert 'Sigues donde lo dejaste' not in pg.content()
    pg.locator('article.ent', has_text='Sentadilla').locator('.hecho').first.click(); pg.wait_for_timeout(300)
    shot(pg, '01_lower_de_cero')
    pg.get_by_role('button', name='Enviar a Coach').click(); pg.wait_for_timeout(1500)
    s = [x for x in local(pg)['sesiones'] if x['dia'] == 'Lower 1'][0]
    assert s['fecha'] == hoy.isoformat() and s['minutos'] < 60, (s['fecha'], s['minutos'])
    pg.goto(f"{BASE}/?a={a['token']}"); pg.wait_for_timeout(900)

    # ---------- a medias hace 6 días: pregunta ----------
    abrir('Upper 1')
    caja = pg.locator('.borrador-viejo'); assert caja.count() == 1, 'debe preguntar'
    assert '1 serie anotada' in caja.inner_text(), caja.inner_text()
    shot(pg, '02_pregunta')
    caja.get_by_role('button', name='Empezar uno nuevo hoy').click(); pg.wait_for_timeout(500)
    assert pg.locator('article.ent', has_text='Press banca').locator('.hecho.on, .hecho[aria-pressed="true"]').count() == 0, 'empieza sin la serie vieja'
    pb = pg.locator('article.ent', has_text='Press banca'); pb.locator('.hecho').first.click(); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Enviar a Coach').click(); pg.wait_for_timeout(1500)
    s = [x for x in local(pg)['sesiones'] if x['dia'] == 'Upper 1'][0]
    assert s['fecha'] == hoy.isoformat(), s['fecha']

    # ---------- a medias hace 6 días y decide seguirlo: va con su fecha y sin 600 minutos ----------
    pg.evaluate("([k2, b2]) => localStorage.setItem(k2, JSON.stringify(b2))", [k2, B2])
    pg.goto(f"{BASE}/?a={a['token']}"); pg.wait_for_timeout(900)
    abrir('Upper 1')
    pg.locator('.borrador-viejo').get_by_role('button', name='Seguir ese entreno y enviarlo').click(); pg.wait_for_timeout(600)
    shot(pg, '03_seguir')
    pg.get_by_role('button', name='Enviar a Coach').click(); pg.wait_for_timeout(1500)
    s = [x for x in local(pg)['sesiones'] if x['dia'] == 'Upper 1' and x['fecha'] == viejo]
    assert len(s) == 1 and s[0]['minutos'] == 10, s
    br.close()

assert not errs, errs
print('e2e borrador OK')
