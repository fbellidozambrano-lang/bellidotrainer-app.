# Recorrido en tamaño iPhone (modo local): "Su año" del asesorado. El coach ve la vista previa, lo activa
# y el asesorado lo ve arriba en su inicio, recorre las historias y comparte la imagen final.
import os, sys, json, uuid, datetime, random
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:4173')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/claude-0/shots-anio'
os.makedirs(OUT, exist_ok=True)
errs = []
U = lambda: str(uuid.uuid4())
hoy = datetime.date.today(); ANIO = hoy.year - 1 if hoy.month <= 2 else hoy.year
def shot(pg, n): pg.wait_for_timeout(900); pg.screenshot(path=f'{OUT}/{n}.png')

random.seed(7)
a = {'id': U(), 'nombre': 'Mariana Prueba', 'token': 'tokanio00000000000mariana', 'datos': {'sexo': 'F', 'tel': '04121234567'}, 'sinCodigo': True}
b = {'id': U(), 'nombre': 'Nuevo Sinentrenos', 'token': 'tokanio000000000000nuevo', 'datos': {}, 'sinCodigo': True}
S = lambda e, g, p, r, n: {'ejercicio': e, 'grupo': g, 'serie': n, 'peso': p, 'reps': r, 'rpe': 8}
ses = []
d = datetime.date(ANIO, 1, 8); i = 0
while d <= min(hoy, datetime.date(ANIO, 12, 20)):
    if d.weekday() in (0, 2, 4) and random.random() < 0.8:
        k = i / 60
        series = [S('Hip thrust', 'Glúteos', round(60 + 50 * k), 10, n) for n in (1, 2, 3)] + [S('Sentadilla búlgara', 'Cuádriceps', round(10 + 8 * k), 10, n) for n in (1, 2, 3)]
        if d.weekday() == 2: series += [S('Jalón al pecho', 'Espalda', round(30 + 15 * k), 12, n) for n in (1, 2, 3)]
        ses.append({'id': U(), 'asesoradoId': a['id'], 'programaId': None, 'programaNombre': 'Plan', 'dia': 'Lower' if d.weekday() != 2 else 'Upper', 'fecha': d.isoformat(), 'minutos': 55, 'origen': 'asesorado', 'notas': {}, 'series': series})
        i += 1
    d += datetime.timedelta(days=1)
DATA = {'asesorados': [a, b], 'programas': [], 'sesiones': ses, 'biblioteca': [], 'plantillas': [], 'controles': []}
local = lambda pg: json.loads(pg.evaluate("localStorage.getItem('bt:v9:local')"))

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, accept_downloads=True)
    ctx.route('**/config.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body='window.BT_CONFIG={};'))
    c = ctx.new_page(); c.on('pageerror', lambda e: errs.append('coach: ' + str(e)))
    c.goto(BASE + '/'); c.evaluate("d => { localStorage.clear(); localStorage.setItem('bt:v9:local', JSON.stringify(d)); }", DATA)

    # ---------- coach ----------
    c.goto(f"{BASE}/?r=1#/a/{a['id']}"); c.wait_for_timeout(900)
    item = c.locator('.item', has_text=f'Su {ANIO}'); assert item.count() == 1, 'el hub ofrece su año'
    item.click(); c.wait_for_timeout(600)
    t = c.locator('.pantalla').inner_text(); print('coach:', ' | '.join(t.split('\n')[:14]))
    assert str(len(ses)) in t and 'Hip thrust' in t and 'todavía no lo ve' in t, t
    shot(c, '01_coach_vista')
    c.get_by_role('button', name='Ver la presentación').click(); c.wait_for_timeout(700)
    assert c.locator('.wr').count() == 1 and 'vista previa' in c.locator('.wr-cab').inner_text().lower()
    c.get_by_role('button', name='Cerrar').first.click(); c.wait_for_timeout(300)
    c.get_by_role('button', name='Mostrar a Mariana').click(); c.wait_for_timeout(700)
    assert next(x for x in local(c)['asesorados'] if x['id'] == a['id'])['datos']['wrapped'] == ANIO
    assert 'ya lo ve en su app' in c.locator('.pantalla').inner_text()
    shot(c, '02_coach_activado')
    # sin entrenos: no hay tarjeta en su hub
    c.goto(f"{BASE}/?r=1#/a/{b['id']}"); c.wait_for_timeout(700)
    assert c.locator('.item', has_text=f'Su {ANIO}').count() == 0

    # ---------- asesorada ----------
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append('asesorada: ' + str(e)))
    pg.goto(f"{BASE}/?a={a['token']}"); pg.wait_for_timeout(1000)
    if pg.get_by_role('alertdialog').count(): pg.get_by_role('button', name='Entendido').click()
    card = pg.locator('.wr-abrir'); assert card.count() == 1, 'tarjeta de su año en el inicio'
    shot(pg, '03_inicio_tarjeta')
    card.click(); pg.wait_for_timeout(800)
    n = 0; vistos = []
    while pg.locator('.wr-final').count() == 0 and n < 14:
        lam = pg.locator('.wr-lamina'); vistos.append(lam.inner_text().split('\n')[0]); shot(pg, f'1{n:02d}_lamina')
        pg.get_by_role('button', name='Siguiente').click(); pg.wait_for_timeout(500); n += 1
    print('láminas:', vistos)
    assert pg.locator('.wr-final').count() == 1 and n >= 7, n
    assert any('ejercicio del año' in v.lower() for v in vistos) and any('creciste' in v.lower() for v in vistos), vistos
    shot(pg, '20_final')
    with pg.expect_download() as dl: pg.get_by_role('button', name=f'Compartir mi {ANIO}').click()
    p = dl.value.path(); assert os.path.getsize(p) > 20000, 'imagen para compartir'
    import shutil; shutil.copy(p, f'{OUT}/21_imagen.png')
    pg.locator('.wr-final').get_by_role('button', name='Cerrar').click(); pg.wait_for_timeout(500)
    assert pg.locator('.wr').count() == 0 and pg.locator('.wr-abrir').count() == 1
    br.close()

assert not errs, errs
print('e2e anio OK')
