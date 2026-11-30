# Recorrido en tamaño iPhone (modo local) del apartado de alimentación:
# coach: importa USDA a la base, busca, crea un alimento personalizado, pone objetivos y micronutrientes,
# sube el plan de selección flexible (PDF de prueba armado con test/plan_pdf.py) y arma una receta.
# asesorada: agrega desde su plan, desde la receta y por búsqueda, anota agua y sal, y ve los contadores.
import os, re, sys, json, uuid, datetime, time
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from plan_pdf import armar

BASE = os.environ.get('BASE', 'http://localhost:4173')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/claude-0/shots-ali'
os.makedirs(OUT, exist_ok=True)
PDF = os.path.join(OUT, 'plan_prueba.pdf'); armar(PDF)
errs = []
hoy = datetime.date.today()
U = lambda: str(uuid.uuid4())
def shot(pg, n, full=False): pg.wait_for_timeout(450); pg.screenshot(path=f'{OUT}/{n}.png', full_page=full)

a = {'id': U(), 'nombre': 'Asesorada Ejemplo', 'objetivo': 'Hipertrofia', 'nivel': 'Intermedio', 'token': 'tokalimentacion00asesorada', 'datos': {'sexo': 'F'}}
DATA = {'asesorados': [a], 'programas': [], 'sesiones': [], 'biblioteca': [], 'plantillas': [], 'controles': []}
local = lambda pg: json.loads(pg.evaluate("localStorage.getItem('bt:v9:local')"))

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    ctx.route('**/config.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body='window.BT_CONFIG={};'))
    c = ctx.new_page(); c.on('pageerror', lambda e: errs.append('coach: ' + str(e)))
    c.goto(BASE + '/'); c.evaluate("d => { localStorage.clear(); localStorage.setItem('bt:v9:local', JSON.stringify(d)); }", DATA)
    c.goto(BASE + '/'); c.wait_for_timeout(800)

    # ---------- base de alimentos: importar los tres conjuntos de USDA ----------
    c.locator('.losa', has_text='Alimentos').click(); c.wait_for_timeout(900)
    items = c.locator('.item.imp'); assert items.count() == 4, items.count()
    shot(c, '01_base_vacia')
    for nombre in ('Foundation', 'SR Legacy', 'FNDDS', 'Venezuela'):
        it = c.locator('.item.imp', has_text=nombre); t0 = time.time()
        it.get_by_role('button', name='Importar').click()
        it.get_by_role('button', name='Revisar').wait_for(timeout=240000)
        print(f'{nombre}: {time.time() - t0:.1f} s · {it.locator(".item-t span").first.inner_text()}')
    kp = c.locator('.kpi').first.locator('b').inner_text().replace('.', '')
    assert int(kp) == 363 + 7793 + 5431 + 313, kp
    shot(c, '02_base_importada', True)
    # repetir: no duplica
    c.locator('.item.imp', has_text='Foundation').get_by_role('button', name='Revisar').click()
    c.locator('.item.imp', has_text='Foundation').get_by_role('button', name='Revisar').wait_for(timeout=120000); c.wait_for_timeout(500)
    assert c.locator('.kpi').first.locator('b').inner_text().replace('.', '') == kp, 'repetir la importación no debe duplicar'

    # ---------- catálogo de Venezuela: pendientes y equivalencias ----------
    ve = c.locator('.item.imp', has_text='Venezuela'); assert '639 pendientes' in ve.inner_text(), ve.inner_text()
    ve.get_by_role('button', name='Ver pendientes').click(); c.wait_for_timeout(500)
    h = c.locator('.hoja').last; assert 'Pendientes del catálogo (639)' in h.inner_text()
    h.get_by_label('Buscar pendiente').fill('yuca'); c.wait_for_timeout(200)
    assert h.locator('.pend-ve', has_text='Yuca, hervido').count() == 1
    shot(c, '02b_pendientes_ve')
    h.locator('.pend-ve', has_text='Yuca, hervido').get_by_role('button', name='Completar').click(); c.wait_for_timeout(400)
    h = c.locator('.hoja').last; assert h.locator('input.in').first.input_value() == 'Yuca, hervido' and 'VE-0122' in h.inner_text()
    h.get_by_role('button', name='Cancelar').click(); c.wait_for_timeout(300)
    c.get_by_role('button', name='Buscar alimento').click(); c.wait_for_timeout(300)
    c.get_by_label('Buscar alimento').fill('caraota negra hervida sin sal'); c.wait_for_timeout(1200)
    primero = c.locator('.nres-i').first.inner_text(); assert 'Caraota negra, hervido sin sal' in primero, primero
    c.locator('.nres-i').first.click(); c.wait_for_timeout(700)
    t = c.locator('.hoja').last.inner_text(); assert 'Sin análisis propio' in t and '173735' in t and 'estimado' in t, t[:600]
    shot(c, '02c_ficha_ve', True)
    c.goto(BASE + '/?r=1#/alimentos'); c.wait_for_timeout(900)

    # ---------- búsqueda y ficha ----------
    c.get_by_role('button', name='Buscar alimento').click(); c.wait_for_timeout(300)
    c.get_by_label('Buscar alimento').fill('pechuga de pollo cruda'); c.wait_for_timeout(1200)
    primero = c.locator('.nres-i').first.inner_text(); print('primer resultado:', primero.replace('\n', ' | '))
    assert 'pechuga' in primero.lower() and 'crud' in primero.lower(), primero
    shot(c, '03_buscar')
    c.locator('.nres-i').first.click(); c.wait_for_timeout(700)
    t = c.locator('.hoja').last.inner_text(); assert 'USDA' in t and '100 g' in t, t[:400]
    shot(c, '04_ficha', True)
    c.keyboard.press('Escape'); c.wait_for_timeout(200)
    c.goto(BASE + '/#/alimentos'); c.wait_for_timeout(700)

    # ---------- alimento personalizado ----------
    c.get_by_role('button', name='Personalizado').click(); c.wait_for_timeout(300)
    h = c.locator('.hoja').last
    h.locator('input.in').first.fill('Arepa de la panadería del barrio')
    for et, v in (('Energía', '219'), ('Proteína', '4,6'), ('Grasa total', '1,2')):
        h.get_by_label(f'{et}', exact=False).first.fill(v)
    shot(c, '05_personalizado')
    h.get_by_role('button', name='Guardar').click(); c.wait_for_timeout(600)
    assert c.locator('.kpi').nth(1).locator('b').inner_text() == '1'

    # ---------- objetivos ----------
    c.goto(f"{BASE}/#/a/{a['id']}"); c.wait_for_timeout(600)
    c.locator('button.item', has_text='Objetivos, plan, recetas').click(); c.wait_for_timeout(900)
    c.locator('.tab-dia', has_text='Objetivos').click(); c.wait_for_timeout(300)
    c.get_by_label('Calorías (kcal)').fill('2000'); c.get_by_label('Proteína (g)').fill('110'); c.get_by_label('Carbohidratos (g)').fill('250'); c.get_by_label('Grasa (g)').fill('62')
    c.locator('.chip', has_text='5').first.click()
    c.get_by_label('Agua (ml al día)').fill('2500'); c.get_by_label('Sal máxima (g al día)').fill('5')
    c.locator('.chip', has_text='+ Fibra').first.click(); c.get_by_label('Meta de Fibra', exact=False).first.fill('25')
    c.locator('.chip', has_text='+ Sodio').first.click(); c.get_by_label('Meta de Sodio', exact=False).first.fill('2300')
    shot(c, '06_objetivos', True)
    c.get_by_role('button', name='Guardar objetivos').click(); c.wait_for_timeout(700)

    # ---------- plan desde el PDF ----------
    c.locator('.tab-dia', has_text='Plan').click(); c.wait_for_timeout(300)
    with c.expect_file_chooser() as fc: c.get_by_role('button', name='Subir plan (PDF)').click()
    fc.value.set_files(PDF); c.locator('.pv-res').wait_for(timeout=30000); c.wait_for_timeout(800)
    res = c.locator('.pv-res').inner_text(); print(res.replace('\n', ' | '))
    assert '2.300 kcal' in res and '4 comidas' in res and 'agua 2,5–3\xa0L' in res, res
    assert 'Sin ficha' not in res, res
    shot(c, '07_plan_leido')
    c.locator('details.pv').nth(0).scroll_into_view_if_needed(); shot(c, '08_plan_desayuno', True)
    c.get_by_role('button', name='Guardar plan').click(); c.wait_for_timeout(900)
    c.locator('.tab-dia', has_text='Objetivos').click(); c.wait_for_timeout(400)
    assert c.get_by_label('Calorías (kcal)').input_value() == '2300'
    assert c.get_by_label('Sal máxima (g al día)').input_value() == '5', 'la sal del coach se conserva al usar los objetivos del plan'
    assert c.locator('.micro-f').count() == 2, 'los micronutrientes se conservan'

    # ---------- receta ----------
    c.locator('.tab-dia', has_text='Recetas').click(); c.wait_for_timeout(300)
    c.get_by_role('button', name='Nueva receta').click(); c.wait_for_timeout(300)
    h = c.locator('.hoja').last; h.locator('input.in').first.fill('Revoltillo de claras con arepa')
    for q, g in (('claras de huevo crudas', '198'), ('harina de maiz', '85')):
        h.get_by_role('button', name='Ingrediente').click(); c.wait_for_timeout(300)
        c.get_by_label('Buscar alimento').fill(q); c.wait_for_timeout(1200)
        c.locator('.nres-i').first.click(); c.locator('.rapido .btn.oro', has_text='Usar').wait_for()
        c.get_by_label('Gramos', exact=True).fill(g); c.locator('.rapido .btn.oro', has_text='Usar').click(); c.wait_for_timeout(400)
    tot = c.locator('.hoja').last.locator('.ficha-tot').inner_text(); print('receta:', tot.replace('\n', ' '))
    shot(c, '09_receta', True)
    c.locator('.hoja-acc .btn.oro', has_text='Guardar').last.click(); c.wait_for_timeout(800)
    assert c.locator('.lista .item', has_text='Revoltillo').count() == 1

    # ---------- asesorada ----------
    p = ctx.new_page(); p.on('pageerror', lambda e: errs.append('asesorada: ' + str(e)))
    p.goto(f"{BASE}/?a={a['token']}"); p.wait_for_timeout(900)
    if p.get_by_role('alertdialog').count(): p.get_by_role('button', name='Entendido').click()
    p.locator('.losa', has_text='alimentación').click(); p.wait_for_timeout(1200)
    shot(p, '10_diario_vacio')
    assert '2.100' in p.locator('.cont').inner_text() or '2.300' in p.locator('.cont').inner_text()
    # desde el plan: desayuno, pechuga + arepa
    p.locator('.comida-n').nth(0).get_by_role('button', name='Agregar').click(); p.wait_for_timeout(400)
    shot(p, '11_agregar_plan', True)
    p.locator('.pl-o').first.click(); p.wait_for_timeout(500)
    p.locator('.pl-o', has_text='Arepa').first.click(); p.wait_for_timeout(500)
    p.locator('.hoja .grasa, .pl-o', has_text='Aguacate').first.click(); p.wait_for_timeout(500)
    p.keyboard.press('Escape'); p.wait_for_timeout(300)
    # receta en el almuerzo
    p.locator('.comida-n').nth(1).get_by_role('button', name='Agregar').click(); p.wait_for_timeout(300)
    p.locator('.hoja .seg button', has_text='Recetas').click(); p.wait_for_timeout(200)
    p.locator('.hoja .item', has_text='Revoltillo').click(); p.wait_for_timeout(500)
    p.keyboard.press('Escape'); p.wait_for_timeout(300)
    # búsqueda libre en la merienda
    p.locator('.comida-n').nth(2).get_by_role('button', name='Agregar').click(); p.wait_for_timeout(300)
    p.locator('.hoja .seg button', has_text='Buscar').click(); p.wait_for_timeout(300)
    p.get_by_label('Buscar alimento').fill('cambur'); p.wait_for_timeout(1200)
    shot(p, '12a_buscar_lista')
    # se abre ahí mismo: gramos con − / +, porciones y lo que aporta, sin otra capa encima
    p.locator('.nres-i').first.click(); p.locator('.rapido .btn.oro', has_text=re.compile(r'\d+ g$')).wait_for()
    p.get_by_role('button', name='Más gramos').click(); assert p.get_by_label('Gramos', exact=True).input_value() == '110'
    p.get_by_label('Gramos', exact=True).fill('120'); p.wait_for_timeout(200)
    assert p.locator('.rap-t b').first.inner_text() != '—'
    shot(p, '12b_rapido')
    p.locator('.rapido .btn.oro').click(); p.wait_for_timeout(600)
    assert p.locator('.nres-ok').count() == 1, 'el agregado queda marcado y la lista sigue abierta'
    # lo agregado y cómo se llena la comida se ven ahí mismo, sin volver a la pantalla de alimentación
    pc = p.locator('.pcom'); t0 = pc.inner_text().replace('\n', ' '); print('panel:', t0)
    assert 'Merienda' in t0 and '1 alimento' in t0 and 'Todo el día' in t0, t0
    kc0 = int(pc.locator('.pc-kc b').inner_text().replace('.', '')); assert kc0 > 0
    # lo agregado se lee ahí mismo, sin tocar nada: nombre, gramos y lo que aporta
    assert pc.locator('.pc-i').count() == 1 and 'Cambur' in pc.locator('.pc-i').inner_text() and '120 g' in pc.locator('.pc-i').inner_text()
    shot(p, '12e_panel')
    # ajustar la porción desde el panel: 120 → 180 g
    pc.get_by_role('button', name=re.compile('^Ajustar ')).click(); p.wait_for_timeout(300)
    h = p.locator('.hoja').last; h.get_by_label('Gramos').fill('180'); p.wait_for_timeout(150)
    shot(p, '12f_ajustar_en_busqueda')
    h.locator('.hoja-acc .btn.oro').click(); p.wait_for_timeout(600)
    kc1 = int(p.locator('.pcom .pc-kc b').inner_text().replace('.', '')); assert abs(kc1 - kc0 * 1.5) <= 1, (kc0, kc1)
    assert '180 g' in p.locator('.pcom .pc-i').inner_text() and p.locator('.velo').count() == 1, 'vuelve a la búsqueda'
    # ficha completa dentro de la misma hoja (antes era una hoja encima de otra: pantalla casi negra)
    p.locator('.nres-i').nth(1).click(); p.locator('.rapido').get_by_role('button', name='Ficha completa').click(); p.wait_for_timeout(700)
    assert p.locator('.velo').count() == 1 and p.locator('.ficha-dentro').count() == 1
    shot(p, '12c_ficha_dentro')
    p.locator('.volver-n').click(); p.wait_for_timeout(300); assert p.locator('.nres-i').count() > 1
    # sin texto: recientes con sus gramos y sugerencias
    p.get_by_role('button', name='Borrar búsqueda').click(); p.wait_for_timeout(300)
    assert 'Recientes' in p.locator('.hoja').inner_text() and p.locator('.nres-i').count() == 1
    shot(p, '12d_recientes')
    p.keyboard.press('Escape'); p.wait_for_timeout(300)
    if p.locator('.hoja').count(): p.keyboard.press('Escape'); p.wait_for_timeout(300)
    # agua y sal
    p.get_by_role('button', name='+500 ml').click(); p.wait_for_timeout(300); p.get_by_role('button', name='+250 ml').click(); p.wait_for_timeout(300)
    p.get_by_role('button', name='+ Sal añadida').click(); p.wait_for_timeout(200); p.locator('.hoja .chip', has_text='2 g').click(); p.get_by_role('button', name='Anotar').click(); p.wait_for_timeout(500)
    cont = p.locator('.cont').inner_text().replace('\n', ' '); print('contador:', cont)
    assert p.locator('.agua b').inner_text() == '750'
    regs = p.locator('.reg').count(); assert regs == 5, regs
    shot(p, '12_diario', True)
    p.locator('details.micros summary').click(); p.wait_for_timeout(300); p.locator('details.micros').scroll_into_view_if_needed(); shot(p, '13_micros')
    p.locator('.reg-t').first.click(); p.wait_for_timeout(400); shot(p, '14_detalle_registro')
    t = p.locator('.hoja').last.inner_text(); assert 'Calculado con' in t and 'USDA' in t, t
    p.keyboard.press('Escape')
    p.wait_for_timeout(300)
    # ajustar la porción en la pantalla principal: el cambur de la merienda de 180 a 90 g
    m = p.locator('.comida-n').nth(2); kcm = m.locator('.comida-cab span').inner_text()
    m.get_by_role('button', name=re.compile('^Ajustar porción de ')).first.click(); p.wait_for_timeout(300)
    h = p.locator('.hoja').last; assert h.get_by_label('Gramos').input_value() == '180'
    h.locator('.chip', has_text='0,5×').click(); p.wait_for_timeout(150); assert h.get_by_label('Gramos').input_value() == '90'
    shot(p, '14b_ajustar_porcion')
    h.locator('.hoja-acc .btn.oro').click(); p.wait_for_timeout(600)
    assert p.locator('.velo').count() == 0 and '90 g' in m.locator('.reg').first.inner_text(), m.inner_text()
    assert m.locator('.comida-cab span').inner_text() != kcm, 'las kcal de la comida se recalculan'
    assert p.locator('.reg').count() == 5, 'se cambia, no se duplica'
    shot(p, '14c_porcion_ajustada', True)

    # ---------- guardar comida y día, y repetirlos otro día ----------
    p.locator('.comida-n').nth(0).get_by_role('button', name='Guardar').click(); p.wait_for_timeout(300)
    assert p.get_by_label('Nombre del guardado').input_value().startswith('Desayuno: ')
    p.get_by_label('Nombre del guardado').fill('Desayuno de semana'); shot(p, '16_guardar_comida')
    p.locator('.hoja-acc .btn.oro', has_text='Guardar').click(); p.wait_for_timeout(600)
    p.get_by_role('button', name='Guardar este día').click(); p.wait_for_timeout(300)
    p.locator('.hoja-acc .btn.oro', has_text='Guardar').click(); p.wait_for_timeout(600)
    g = [x for x in local(p).get('nutri_guardados', []) if x['asesorado_id'] == a['id']]
    assert sorted(x['tipo'] for x in g) == ['comida', 'dia'] and next(x for x in g if x['tipo'] == 'dia')['items'].__len__() == 5, g
    # ayer: repetir el día guardado
    p.get_by_role('button', name='Día anterior').click(); p.wait_for_timeout(500)
    assert p.locator('.reg').count() == 0
    p.get_by_role('button', name='Repetir un día').click(); p.wait_for_timeout(400)
    t = p.locator('.hoja').inner_text(); assert 'Días guardados' in t and 'Días anteriores' in t, t
    shot(p, '17_repetir_dia')
    p.locator('.rep-t').first.click(); p.wait_for_timeout(1000)
    assert p.locator('.reg').count() == 5, p.locator('.reg').count()
    # y la comida guardada en la cena
    p.locator('.comida-n').nth(3).get_by_role('button', name='Agregar').click(); p.wait_for_timeout(300)
    p.locator('.hoja .seg button', has_text='Mis comidas').click(); p.wait_for_timeout(300)
    t = p.locator('.hoja').inner_text(); assert 'Desayuno de semana' in t and 'Esta comida otros días' not in t, t
    shot(p, '18_guardadas')
    p.locator('.rep-t', has_text='Desayuno de semana').click(); p.wait_for_timeout(1000)
    assert p.locator('.comida-n').nth(3).locator('.reg').count() == 3
    ayer = (hoy - datetime.timedelta(days=1)).isoformat()
    rs = [x for x in local(p)['nutri_registros'] if x['fecha'] == ayer]
    assert len(rs) == 8 and all(x['detalle'].get('repetido') for x in rs), len(rs)
    shot(p, '19_ayer_repetido', True)
    p.get_by_role('button', name='Día siguiente').click(); p.wait_for_timeout(400)

    # ---------- planificar mañana con una comida completa creada desde cero ----------
    assert p.locator('.dia-plan').count() == 0, 'hoy no muestra el aviso de planificación'
    p.get_by_role('button', name='Día siguiente').click(); p.wait_for_timeout(600)
    assert 'Planificando · mañana' in p.locator('.dia-plan').inner_text() and p.locator('.reg').count() == 0
    p.get_by_role('button', name=re.compile('^Mis comidas')).click(); p.wait_for_timeout(300)
    assert 'Desayuno de semana' in p.locator('.hoja').last.inner_text()
    p.get_by_role('button', name='Crear una comida completa').click(); p.wait_for_timeout(400)
    for q, g in [('cambur', '120'), ('caraota negra hervida sin sal', '150')]:
        p.get_by_label('Buscar alimento').fill(q); p.wait_for_timeout(1200)
        p.locator('.nres-i').first.click(); p.locator('.rapido .btn.oro', has_text=re.compile(r'\d+ g$')).wait_for()
        p.get_by_label('Gramos', exact=True).fill(g); p.wait_for_timeout(150); p.locator('.rapido .btn.oro').click(); p.wait_for_timeout(500)
    assert '2 alimentos' in p.locator('.pcom').inner_text(), p.locator('.pcom').inner_text()
    shot(p, '19b_crear_comida_buscar')
    p.keyboard.press('Escape'); p.wait_for_timeout(300)
    assert p.get_by_label('Nombre de la comida').count() == 1, 'Escape cierra solo la búsqueda, no la comida que se está armando'
    p.get_by_label('Nombre de la comida').fill('Almuerzo de caraotas')
    assert p.locator('.ec-i').count() == 2
    gi = p.locator('.ec-i').nth(1).locator('input'); assert gi.input_value() == '150'
    gi.fill('200'); gi.press('Enter'); p.wait_for_timeout(200); assert gi.input_value() == '200'
    shot(p, '19c_crear_comida')
    p.locator('.hoja-acc .btn.oro', has_text='Guardar comida').click(); p.wait_for_timeout(700)
    g = [x for x in local(p).get('nutri_guardados', []) if x['asesorado_id'] == a['id'] and x['nombre'] == 'Almuerzo de caraotas']
    assert len(g) == 1 and len(g[0]['items']) == 2 and g[0]['items'][1]['gramos'] == 200, g
    assert 'Almuerzo de caraotas' in p.locator('.hoja').last.inner_text(); shot(p, '19d_mis_comidas')
    p.locator('.hoja').last.get_by_role('button', name='Cerrar').click(); p.wait_for_timeout(300)
    # agregarla entera al almuerzo de mañana
    p.locator('.comida-n').nth(1).get_by_role('button', name='Agregar').click(); p.wait_for_timeout(300)
    p.locator('.hoja .seg button', has_text='Mis comidas').click(); p.wait_for_timeout(300)
    p.locator('.rep-t', has_text='Almuerzo de caraotas').click(); p.wait_for_timeout(1000)
    assert p.locator('.comida-n').nth(1).locator('.reg').count() == 2
    man = (hoy + datetime.timedelta(days=1)).isoformat()
    assert len([x for x in local(p)['nutri_registros'] if x['fecha'] == man]) == 2
    shot(p, '19e_manana_planificado', True)
    p.get_by_role('button', name='Volver a hoy').click(); p.wait_for_timeout(500)
    assert p.locator('.dia-plan').count() == 0 and p.locator('.reg').count() == 5

    # ---------- coach ve el registro ----------
    c.locator('.tab-dia', has_text='Registro').click(); c.wait_for_timeout(300); c.reload(); c.wait_for_timeout(1200)
    c.locator('.tab-dia', has_text='Registro').click(); c.wait_for_timeout(500)
    assert c.locator('.reg').count() == 5, c.locator('.reg').count()
    shot(c, '15_coach_registro', True)

    # ---------- objetivos distintos por día ----------
    c.locator('.tab-dia', has_text='Objetivos').click(); c.wait_for_timeout(400)
    c.locator('.chip', has_text='+ Día de entreno').click(); c.locator('.chip', has_text='+ Día de descanso').click(); c.wait_for_timeout(200)
    assert c.locator('.tipo-d').count() == 2
    c.get_by_label('kcal de Día de entreno').fill('2400'); c.get_by_label('C (g) de Día de entreno').fill('350')
    c.get_by_label('kcal de Día de descanso').fill('1800'); c.get_by_label('C (g) de Día de descanso').fill('200')
    c.locator('.tipo-d').first.scroll_into_view_if_needed(); shot(c, '20_tipos_de_dia')
    c.get_by_role('button', name='Guardar objetivos').click(); c.wait_for_timeout(700)
    o = next(x for x in local(c)['nutri_planes'] if x['asesorado_id'] == a['id'])['objetivos']
    assert [(t['nombre'], t['dias'], t['kcal']) for t in o['dias_tipo']] == [('Día de entreno', [1, 2, 3, 4, 5], 2400), ('Día de descanso', [6, 0], 1800)], o['dias_tipo']
    p.reload(); p.wait_for_timeout(1200)
    if p.get_by_role('alertdialog').count(): p.get_by_role('button', name='Entendido').click()
    if not p.locator('.tipo-dia').count(): p.locator('.losa', has_text='alimentación').click(); p.wait_for_timeout(1200)
    esperado = 'Día de descanso' if hoy.weekday() >= 5 else 'Día de entreno'; otro = 'Día de entreno' if esperado == 'Día de descanso' else 'Día de descanso'
    assert esperado in p.locator('.tipo-dia').inner_text(), p.locator('.tipo-dia').inner_text()
    kc = lambda: p.locator('.anillo').get_attribute('aria-label')
    assert ('2.400' if esperado == 'Día de entreno' else '1.800') in kc(), kc()
    p.locator('.tipo-dia').click(); p.wait_for_timeout(300); shot(p, '21_elegir_tipo')
    p.locator('.hoja .tipo', has_text=otro).click(); p.wait_for_timeout(800)
    assert otro in p.locator('.tipo-dia').inner_text() and 'elegido' in p.locator('.tipo-dia').inner_text()
    assert ('2.400' if otro == 'Día de entreno' else '1.800') in kc(), kc()
    shot(p, '22_tipo_elegido')

    # ---------- otro diseño de plan: formato 2 y opciones o receta fijas ----------
    for fx, nombre_pdf in (('plan_formato2', 'formato2.pdf'), ('plan_variantes', 'variantes.pdf')):
        ruta = os.path.join(OUT, nombre_pdf); armar(ruta, fx)
        c.locator('.tab-dia', has_text='Plan').click(); c.wait_for_timeout(300)
        if c.get_by_role('button', name='Descartar').count(): c.get_by_role('button', name='Descartar').click(); c.wait_for_timeout(300)
        with c.expect_file_chooser() as fc: c.get_by_role('button', name='Reemplazar con otro PDF').click()
        fc.value.set_files(ruta); c.locator('.pv-res', has_text='Leído de').wait_for(timeout=30000); c.wait_for_timeout(600)
        res = c.locator('.pv-res').inner_text(); print(fx, '→', res.replace('\n', ' | ')[:240])
        assert 'Sin ficha' not in res, res
        if fx == 'plan_formato2': assert '2.350 kcal' in res and 'P 180' in res and '4 comidas' in res, res; shot(c, '23_formato2', True)
    for k in range(1, c.locator('details.pv').count()): c.locator('details.pv').nth(k).evaluate('d => d.open = true')
    c.wait_for_timeout(200); assert 'Batido de whey' in c.inner_text('body') and 'Receta fija' in c.inner_text('body')
    c.locator('details.pv', has_text='Batido').scroll_into_view_if_needed(); shot(c, '24_opciones_fijas')
    c.get_by_role('button', name='Guardar plan').click(); c.wait_for_timeout(900)
    p.reload(); p.wait_for_timeout(1200)
    p.locator('.comida-n').nth(1).get_by_role('button', name='Agregar').click(); p.wait_for_timeout(400)
    shot(p, '25_agregar_opcion', True)
    p.locator('.pl-fija', has_text='Batido de whey').click(); p.wait_for_timeout(600)
    r = [x for x in local(p)['nutri_registros'] if x['nombre'] == 'Batido de whey'][0]
    assert r['nutrientes'] == {'kcal': 308, 'proteina': 28, 'carbohidratos': 33, 'grasa': 7} and r['detalle']['valores_de'] == 'plan', r
    br.close()
print('\n'.join(errs) or 'SIN ERRORES')
