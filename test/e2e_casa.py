# Recorrido en tamaño iPhone (modo local): el coach cambia la rutina en casa y el asesorado la ve (aunque su rutina esté bloqueada).
import os, sys, json, uuid
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:4173')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/claude-0/shots-casa'
os.makedirs(OUT, exist_ok=True)
errs = []
U = lambda: str(uuid.uuid4())
def shot(pg, n): pg.wait_for_timeout(400); pg.screenshot(path=f'{OUT}/{n}.png')
ej = lambda n, g: {'id': U(), 'ejercicio': n, 'grupo': g, 'series': 3, 'repMin': 8, 'repMax': 12, 'rpe': 8, 'descanso': 90}
a = {'id': U(), 'nombre': 'Asesorado Casa', 'objetivo': 'Hipertrofia', 'nivel': 'Intermedio', 'token': 'tokcasa000000000asesorado', 'datos': {'sexo': 'M'}}
pr = {'id': U(), 'asesoradoId': a['id'], 'nombre': 'Plan 2 días', 'orden': 0, 'nota': '', 'dias': [
    {'id': U(), 'nombre': 'Pierna', 'ejercicios': [ej('Sentadilla', 'Cuádriceps'), ej('Curl femoral', 'Isquiotibiales'), ej('Hip thrust', 'Glúteo')]},
    {'id': U(), 'nombre': 'Empuje', 'ejercicios': [ej('Press banca', 'Pecho'), ej('Press militar', 'Hombro'), ej('Fondos', 'Tríceps')]}]}
DATA = {'asesorados': [a], 'programas': [pr], 'sesiones': [], 'biblioteca': [], 'plantillas': [], 'controles': []}
local = lambda pg: json.loads(pg.evaluate("localStorage.getItem('bt:v9:local')"))

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    ctx.route('**/config.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body='window.BT_CONFIG={};'))
    c = ctx.new_page(); c.on('pageerror', lambda e: errs.append('coach: ' + str(e)))
    # los datos se siembran antes de que arranque la app (una sola vez por contexto), así no compite con su primer guardado
    ctx.add_init_script("if (!localStorage.getItem('e2e-sembrado')) { localStorage.clear(); localStorage.setItem('bt:v9:local', " + json.dumps(json.dumps(DATA)) + "); localStorage.setItem('e2e-sembrado', '1'); }")
    c.goto(BASE + f"/#/a/{a['id']}"); c.wait_for_timeout(900)

    # ---------- coach: ve la automática y la cambia ----------
    c.locator('.casa-coach', has_text='Rutina en casa').click(); c.wait_for_timeout(400)
    h = c.locator('.hoja').last; t = h.inner_text()
    assert 'Puedes cambiarla' in t and 'Sentadilla búlgara' in t, t
    shot(c, '01_rutina_casa')
    c.get_by_role('button', name='Editar rutina en casa de Pierna').click(); c.wait_for_timeout(400)
    h = c.locator('.hoja').last; assert 'versión automática' in h.inner_text()
    n0 = h.locator('.casa-ej').count(); assert n0 >= 3, n0
    assert h.locator('.hoja-acc .btn.oro').is_disabled(), 'sin cambios no se guarda'
    shot(c, '02_editar_dia')
    # cambiar el primero: nombre y series
    h.locator('.casa-ej-t').first.click(); c.wait_for_timeout(400)
    e = c.locator('.hoja').last; assert 'Editar ejercicio' in e.inner_text()
    e.locator('input.in').first.fill('Zancadas con mochila'); e.locator('input.num').first.fill('4')
    shot(c, '03_cambiar_ejercicio')
    e.locator('.hoja-acc .btn.oro').click(); c.wait_for_timeout(400)
    # Escape en el ejercicio no cierra el día que se está armando
    c.locator('.hoja').last.locator('.casa-ej-t').nth(1).click(); c.wait_for_timeout(300)
    c.keyboard.press('Escape'); c.wait_for_timeout(300)
    h = c.locator('.hoja').last; assert h.locator('.casa-ej').count() == n0, 'Escape solo cierra la hoja de arriba'
    assert 'Zancadas con mochila' in h.locator('.casa-ej').first.inner_text()
    # agregar uno nuevo y quitar el último automático
    h.get_by_role('button', name='Agregar ejercicio').click(); c.wait_for_timeout(300)
    e = c.locator('.hoja').last; e.locator('input.in').first.fill('Puente de glúteo a una pierna'); e.locator('.hoja-acc .btn.oro').click(); c.wait_for_timeout(400)
    h = c.locator('.hoja').last; assert h.locator('.casa-ej').count() == n0 + 1
    ult = h.locator('.casa-ej').nth(n0 - 1).locator('.casa-ej-t strong').inner_text().split('. ', 1)[1]
    h.get_by_role('button', name=f'Quitar {ult}').click(); c.wait_for_timeout(200)
    # subir el nuevo al segundo lugar
    for _ in range(n0 - 2): h.get_by_role('button', name='Subir Puente de glúteo a una pierna').click(); c.wait_for_timeout(100)
    nombres = [x.split('. ', 1)[1] for x in h.locator('.casa-ej-t strong').all_inner_texts()]
    assert nombres[:2] == ['Zancadas con mochila', 'Puente de glúteo a una pierna'] and ult not in nombres, nombres
    shot(c, '04_dia_cambiado')
    h.locator('.hoja-acc .btn.oro').click(); c.wait_for_timeout(700)
    d0 = next(x for x in local(c)['programas'] if x['id'] == pr['id'])['dias'][0]
    assert [x['ejercicio'] for x in d0['casa']] == nombres and d0['casa'][0]['series'] == 4, d0.get('casa')
    assert [x['ejercicio'] for x in d0['ejercicios']] == ['Sentadilla', 'Curl femoral', 'Hip thrust'], 'la rutina del gym no se toca'
    t = c.locator('.hoja').last.inner_text(); assert 'la tuya' in t and 'Zancadas con mochila' in t, t
    shot(c, '05_rutina_casa_tuya')
    c.locator('.hoja').last.get_by_role('button', name='Cerrar').click(); c.wait_for_timeout(300)

    # ---------- asesorado (sin código): la ve tal cual ----------
    at = ctx.new_page(); at.on('pageerror', lambda e: errs.append('atleta: ' + str(e)))
    at.goto(f"{BASE}/?a={a['token']}"); at.wait_for_timeout(900)
    at.locator('.losa', has_text='Ejercicios de casa').click(); at.wait_for_timeout(400)
    assert at.locator('.dia-card.casa').count() == 2
    assert f'{len(nombres)} ejercicios' in at.locator('.dia-card.casa').first.inner_text()
    shot(at, '06_atleta_casa')
    at.locator('.dia-card.casa').first.click(); at.wait_for_timeout(700)
    t = at.inner_text('body').lower(); assert 'zancadas con mochila' in t and 'puente de glúteo a una pierna' in t and ult.lower() not in t, t[:600]  # los nombres se ven en mayúsculas
    shot(at, '07_atleta_entrena_casa')

    # ---------- volver a la automática ----------
    c.locator('.casa-coach', has_text='Rutina en casa').click(); c.wait_for_timeout(300)
    c.get_by_role('button', name='Editar rutina en casa de Pierna').click(); c.wait_for_timeout(300)
    c.get_by_role('button', name='Volver a la versión automática').click(); c.wait_for_timeout(200)
    c.locator('.hoja .btn', has_text='Volver a la automática').last.click(); c.wait_for_timeout(700)
    d0 = next(x for x in local(c)['programas'] if x['id'] == pr['id'])['dias'][0]
    assert 'casa' not in d0, d0
    t = c.locator('.hoja').last.inner_text(); assert 'la tuya' not in t and 'Sentadilla búlgara' in t, t
    shot(c, '08_vuelve_automatica')
    br.close()

assert not errs, errs
print('e2e casa OK')
