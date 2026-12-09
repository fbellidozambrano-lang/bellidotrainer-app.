# Recorrido en tamaño iPhone (modo local con cuenta simulada): aviso de prueba, "Tu plan", límite de asesorados
# y el panel de plataforma del dueño (registrar un pago renueva al entrenador).
import os, sys, json, uuid, datetime
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:4173')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/claude-0/shots-plan'
os.makedirs(OUT, exist_ok=True)
errs = []
U = lambda: str(uuid.uuid4())
def shot(pg, n): pg.wait_for_timeout(400); pg.screenshot(path=f'{OUT}/{n}.png')
dia = lambda n: (datetime.date.today() + datetime.timedelta(days=n)).isoformat()
ases = [{'id': U(), 'nombre': f'Asesorado {i}', 'token': f'tokplan{i:02d}000000000000000', 'datos': {}} for i in range(3)]
DATA = {'asesorados': ases, 'programas': [], 'sesiones': [], 'biblioteca': [], 'plantillas': [], 'controles': [],
        'cuenta': {'plan': 'prueba', 'limite': 3, 'vence': dia(5), 'admin': True, 'nombre': ''},
        'plataforma': {'whatsapp': '+584121234567'},
        'cuentas': [{'id': 'coach-y', 'email': 'coach@y.com', 'nombre': 'Coach Y', 'pais': 'Colombia', 'plan': 'prueba', 'limite': 10, 'vence': dia(-9), 'activos': 4, 'sesiones30': 12},
                    {'id': 'coach-z', 'email': 'z@z.com', 'nombre': '', 'plan': 'pro', 'limite': 30, 'vence': dia(20), 'activos': 18, 'sesiones30': 40}]}
local = lambda pg: json.loads(pg.evaluate("localStorage.getItem('bt:v9:local')"))

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    ctx.route('**/config.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body='window.BT_CONFIG={};'))
    ctx.add_init_script("if (!localStorage.getItem('e2e-sembrado')) { localStorage.clear(); localStorage.setItem('bt:v9:local', " + json.dumps(json.dumps(DATA)) + "); localStorage.setItem('e2e-sembrado', '1'); }")
    c = ctx.new_page(); c.on('pageerror', lambda e: errs.append('coach: ' + str(e)))
    abiertos = []; c.context.on('page', lambda p: abiertos.append(p))
    c.goto(BASE + '/'); c.wait_for_timeout(1000)

    # ---------- inicio: aviso de prueba ----------
    b = c.locator('.plan-banner'); assert b.count() == 1, 'debe salir el aviso del plan'
    assert 'Prueba gratis' in b.inner_text() and '5 días' in b.inner_text(), b.inner_text()
    shot(c, '01_inicio_prueba')

    # ---------- "Tu plan": uso, planes, pedir por WhatsApp, perfil ----------
    b.click(); c.wait_for_timeout(400)
    h = c.locator('.hoja').last; t = h.inner_text()
    assert 'Tu plan' in t and '3' in h.locator('.plan-uso').inner_text() and 'Inicial' in t and 'Pro' in t and 'Élite' in t, t
    assert h.locator('.plan-uso-b i.lleno').count() == 1, 'uso al 100 % en rojo'
    h.locator('.plan-op', has_text='Élite').click(); c.wait_for_timeout(200)
    shot(c, '02_tu_plan')
    with c.expect_popup() as pop: h.get_by_role('button', name='Pedir el plan Élite por WhatsApp').click()
    u = pop.value.url; pop.value.close()
    from urllib.parse import unquote_plus
    assert '584121234567' in u and 'plan Élite (hasta 60 asesorados, 55 USD al mes)' in unquote_plus(u) and 'teléfono' not in unquote_plus(u), unquote_plus(u)
    h.get_by_label('Tu nombre o el de tu negocio').fill('Team Prueba')
    h.get_by_label('País').fill('Venezuela')
    h.get_by_role('button', name='Guardar perfil').click(); c.wait_for_timeout(400)
    assert local(c)['cuenta']['nombre'] == 'Team Prueba'
    c.keyboard.press('Escape'); c.wait_for_timeout(300)

    # ---------- el límite se respeta al crear ----------
    c.get_by_role('button', name='Nuevo asesorado').first.click(); c.wait_for_timeout(300)
    h = c.locator('.hoja').last; h.get_by_label('Nombre y apellido').fill('Cuarto Asesorado')
    h.get_by_role('button', name='Crear').click(); c.wait_for_timeout(600)
    assert 'límite de tu plan' in c.content(), 'debe avisar el límite'
    assert len([x for x in local(c)['asesorados'] if not x.get('archivado')]) == 3
    shot(c, '03_limite')
    c.keyboard.press('Escape'); c.wait_for_timeout(300)

    # ---------- panel de plataforma ----------
    c.goto(BASE + '/#/ajustes'); c.wait_for_timeout(600)
    assert c.get_by_text('Plan, pagos y perfil').count() == 1
    c.get_by_role('button', name='Plataforma').click(); c.wait_for_timeout(700)
    t = c.locator('.pantalla').inner_text()
    assert 'Coach Y' in t and 'z@z.com' in t and 'ingreso mensual estimado' in t.lower(), t
    assert '$35' in c.locator('.admin-mrr').inner_text(), 'pro activo suma 35'
    shot(c, '04_plataforma')
    c.locator('.chip', has_text='Vencidos').click(); c.wait_for_timeout(200)
    assert c.locator('.admin-c').count() == 1 and 'Coach Y' in c.locator('.admin-c').inner_text()
    c.locator('.admin-c').click(); c.wait_for_timeout(500)
    h = c.locator('.hoja').last; assert 'Sin pagos registrados' in h.inner_text(), h.inner_text()
    shot(c, '05_cuenta')
    h.get_by_role('button', name='Registrar pago').first.click(); c.wait_for_timeout(300)
    h = c.locator('.hoja').last
    assert h.get_by_label('Monto').input_value() == '35', 'precio del plan Pro sugerido'
    h.get_by_label('Método').select_option('Binance Pay'); h.get_by_label('Referencia').fill('BNB-123')
    h.get_by_label('Moneda').select_option('USDT')
    shot(c, '06_registrar_pago')
    h.locator('.hoja-acc .btn.oro').click(); c.wait_for_timeout(800)
    y = next(x for x in local(c)['cuentas'] if x['id'] == 'coach-y')
    assert y['plan'] == 'pro' and y['limite'] == 30 and y['vence'] > dia(25), y
    p = local(c)['pagos'][0]; assert p['metodo'] == 'Binance Pay' and p['moneda'] == 'USDT' and p['referencia'] == 'BNB-123', p
    h = c.locator('.hoja').last; assert 'BNB-123' in h.inner_text() and '35 USDT' in h.inner_text(), h.inner_text()
    shot(c, '07_pago_registrado')
    c.keyboard.press('Escape'); c.wait_for_timeout(300)
    c.locator('.chip', has_text='Todos').click(); c.wait_for_timeout(200)
    assert '$70' in c.locator('.admin-mrr').inner_text(), c.locator('.admin-mrr').inner_text()

    # ---------- precios y WhatsApp de ventas ----------
    c.get_by_role('button', name='Precios y venta').click(); c.wait_for_timeout(300)
    h = c.locator('.hoja').last
    h.locator('.plan-cfg').nth(1).get_by_label('Precio').fill('39')
    shot(c, '08_precios')
    h.get_by_role('button', name='Guardar').click(); c.wait_for_timeout(500)
    assert local(c)['plataforma']['planes'][1]['precio'] == 39
    assert '$78' in c.locator('.admin-mrr').inner_text(), c.locator('.admin-mrr').inner_text()

    # ---------- vencido: aviso rojo en el inicio ----------
    c.evaluate("(() => { const d = JSON.parse(localStorage.getItem('bt:v9:local')); d.cuenta.vence = '" + dia(-10) + "'; localStorage.setItem('bt:v9:local', JSON.stringify(d)); })()")
    c.goto(BASE + '/'); c.reload(); c.wait_for_timeout(900)
    b = c.locator('.plan-banner.rojo'); assert b.count() == 1 and 'venció' in b.inner_text(), c.locator('.pantalla').inner_text()[:300]
    shot(c, '09_vencido')
    br.close()

assert not errs, errs
print('E2E plan OK')
