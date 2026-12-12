from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH

SALIDA = Path(r"C:\Users\eduardo\Desktop\katana - página web\public\docs")
SALIDA.mkdir(parents=True, exist_ok=True)
LOGO = Path(r"D:\Users\eduardo Avila\Documents\Compartidos PC\SEE TO ME BRANDING\LOGOS E IMAGENES C2ME\Insignia circular premium de C2Me.png")

EMPRESA = "BERCORP S.A."
MARCA = "C-2Me"
CORREO = "info@bybenjaminromero.com"
WHATSAPP = "+506 6444 1991"
WEB = "c2-me.com"
VIGENTE = "Vigente desde el 11 de diciembre de 2026"


def portada(doc, titulo, subtitulo):
    if LOGO.exists():
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.add_run().add_picture(str(LOGO), width=Inches(1.15))
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(f"{MARCA} · {EMPRESA}")
    r.bold = True
    r.font.size = Pt(12)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(titulo)
    r.bold = True
    r.font.size = Pt(20)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(subtitulo)
    r.font.size = Pt(10.5)
    r.italic = True
    doc.add_paragraph()


def seccion(doc, titulo, parrafos):
    doc.add_heading(titulo, level=1)
    for texto in parrafos:
        doc.add_paragraph(texto)


def pie(doc):
    doc.add_paragraph()
    p = doc.add_paragraph()
    r = p.add_run(f"{MARCA} · {EMPRESA} · {WEB} · {CORREO} · WhatsApp {WHATSAPP}")
    r.font.size = Pt(9)
    r.italic = True


# ---------------------------------------------------------------- Términos
doc = Document()
portada(doc, "Términos y Condiciones de Uso", VIGENTE)
doc.add_paragraph(
    f"Estos términos regulan el uso de la plataforma {MARCA} ({WEB}), operada por {EMPRESA}, "
    "con domicilio en San José, Costa Rica. Al crear una cuenta, contratar un plan o usar la "
    "plataforma, la persona acepta estos términos y la Política de Privacidad."
)
seccion(doc, "1. La cuenta y el acceso", [
    "La cuenta es personal y se identifica con un usuario y una clave. El titular es responsable de "
    "mantener la clave en reserva y de toda actividad realizada con su cuenta.",
    "Los datos de registro deben ser verdaderos y actuales. La plataforma puede suspender cuentas con "
    "datos falsos, suplantación o uso fraudulento.",
    "El identificador (ID) lo asigna la plataforma según el plan y no es transferible.",
])
seccion(doc, "2. Planes, precios e IVA", [
    "Demo es gratuito por 30 días. Basic, Pro y Premium tienen un pago de compra y una mensualidad, "
    "con los límites publicados en c2-me.com al momento de la compra.",
    f"Los precios se muestran en dólares estadounidenses (USD) y se les suma el Impuesto al Valor "
    "Agregado (IVA) de Costa Rica, que actualmente es del 13%. El monto final con IVA es el que se "
    "cobra por Stripe o PayPal.",
    "La mensualidad se paga dentro del panel, en Suscripciones, y al confirmarse el pago se suma un "
    "mes. Si el pago no se realiza, la cuenta conserva 3 días de aviso; después de ese plazo las "
    "páginas dejan de verse y la cuenta no puede crear, cambiar ni publicar hasta que regularice el pago.",
    "La compra de un plan nuevo se realiza en c2-me.com. Al confirmarse el pago se crea la cuenta, se "
    "asigna el ID y se envían por correo la factura y los datos de acceso.",
])
seccion(doc, "3. Uso permitido y prohibido", [
    "La plataforma se usa para crear páginas de campaña, recibir contactos y gestionar la prospección "
    "del negocio del titular.",
    "No está permitido: enviar correo o mensajes masivos no solicitados (spam), publicar contenido "
    "ilegal, engañoso o que vulnere derechos de terceros, suplantar personas o marcas, intentar acceder "
    "a cuentas ajenas, ni afectar la seguridad o el funcionamiento del servicio.",
])
seccion(doc, "4. Contenido del cliente", [
    "El titular conserva los derechos sobre los textos, fotos, videos y datos que sube. Autoriza a "
    f"{MARCA} a almacenarlos y mostrarlos únicamente para prestar el servicio contratado.",
    "El titular declara que cuenta con los derechos y consentimientos necesarios sobre las imágenes y "
    "los datos personales que publique o reciba.",
])
seccion(doc, "5. Propiedad intelectual", [
    f"La marca, el software, el diseño y los contenidos de {MARCA} pertenecen a {EMPRESA}. No se "
    "permite copiarlos, revenderlos ni usarlos fuera de la plataforma sin autorización escrita.",
])
seccion(doc, "6. Disponibilidad y cambios", [
    "El servicio se presta de forma continua, salvo mantenimientos, fallas de terceros (hosting, pagos, "
    "correo o inteligencia artificial) o causas de fuerza mayor. La plataforma puede actualizar funciones "
    "y estos términos; los cambios importantes se avisan en el panel.",
])
seccion(doc, "7. Cancelación y terminación", [
    "El titular puede dejar de usar el servicio o pedir la eliminación de su cuenta. La plataforma puede "
    "suspender o terminar una cuenta por falta de pago, uso prohibido o incumplimiento de estos términos.",
])
seccion(doc, "8. Limitación de responsabilidad", [
    "La plataforma no garantiza resultados comerciales. La responsabilidad total por reclamos se limita "
    "al monto pagado por el plan en los últimos tres meses, salvo dolo o normas imperativas.",
])
seccion(doc, "9. Datos personales", [
    "El tratamiento de datos se rige por la Política de Privacidad, disponible en la misma sección de "
    "documentos de la web.",
])
seccion(doc, "10. Ley aplicable y contacto", [
    "Estos términos se rigen por las leyes de Costa Rica. Cualquier consulta se atiende en "
    f"{CORREO} o por WhatsApp al {WHATSAPP}.",
])
pie(doc)
doc.save(SALIDA / "terminos-c2me.docx")

# ------------------------------------------------------------- Privacidad
doc = Document()
portada(doc, "Política de Privacidad", VIGENTE)
doc.add_paragraph(
    f"{EMPRESA}, operadora de {MARCA} ({WEB}), con domicilio en San José, Costa Rica, es responsable "
    "de los datos personales que trata a través de la plataforma. Esta política explica qué datos se "
    "recogen, para qué, con quién se comparten y cómo ejercer los derechos."
)
seccion(doc, "1. Datos que recogemos", [
    "Datos de la cuenta: nombre, usuario, correo electrónico, teléfono y clave (guardada cifrada).",
    "Datos de facturación opcionales: razón social, cédula jurídica, dirección y correo de factura.",
    "Datos de uso: campañas, páginas, contactos que dejan sus datos, visitas y consumo de la plataforma.",
    "Datos de pago: los procesa Stripe o PayPal. La plataforma no almacena números de tarjeta.",
])
seccion(doc, "2. Para qué los usamos", [
    "Prestar el servicio: crear y mantener la cuenta, las páginas y los contactos.",
    "Facturar, cobrar la compra y la mensualidad, y enviar la factura y los datos de acceso.",
    "Atender soporte, prevenir fraudes, cumplir obligaciones legales y mejorar la plataforma.",
])
seccion(doc, "3. Base legal y consentimiento", [
    "Tratamos los datos para ejecutar el contrato, cumplir obligaciones legales y con el consentimiento "
    "de la persona cuando corresponda. Al crear la cuenta se aceptan estos términos y esta política.",
])
seccion(doc, "4. Con quién se comparten", [
    "Con proveedores que permiten el servicio: Supabase (base de datos y archivos), Stripe y PayPal "
    "(pagos), y el servicio de correo del hosting. Se les entrega solo lo necesario.",
    "No se venden ni se alquilan datos personales. Se entregan a autoridades cuando la ley lo exige.",
])
seccion(doc, "5. Conservación y seguridad", [
    "Los datos se conservan mientras la cuenta esté activa y el tiempo necesario para obligaciones "
    "legales o contables. Luego se eliminan o anonimizan.",
    "Se aplican medidas técnicas y organizativas: claves cifradas, accesos restringidos y conexiones "
    "cifradas. Ningún sistema es totalmente infalible.",
])
seccion(doc, "6. Derechos de la persona", [
    "Se puede solicitar acceso, rectificación, actualización, eliminación u oposición al tratamiento, y "
    "retirar el consentimiento cuando sea la base legal.",
    f"Para ejercerlos, escribe a {CORREO} o al WhatsApp {WHATSAPP}. Se responde en un plazo razonable.",
])
seccion(doc, "7. Cookies y medición", [
    "La plataforma usa cookies y herramientas de medición para recordar preferencias y entender el uso. "
    "Se pueden rechazar desde el aviso de cookies cuando esté disponible.",
])
seccion(doc, "8. Cambios y contacto", [
    "Esta política puede actualizarse; los cambios importantes se avisan en el panel. Consultas: "
    f"{CORREO} o WhatsApp {WHATSAPP}.",
])
pie(doc)
doc.save(SALIDA / "privacidad-c2me.docx")

# ----------------------------------------------------------------- Ética
doc = Document()
portada(doc, "Código de Ética", VIGENTE)
doc.add_paragraph(
    f"Este código establece cómo trabaja {EMPRESA} y cómo se espera que se use {MARCA}. Aplica al "
    "equipo, a los colaboradores y a quienes usan la plataforma para prospectar y vender."
)
seccion(doc, "1. Principios", [
    "Honestidad: la información que se publica y se envía debe ser verdadera y comprobable.",
    "Respeto: trato digno a clientes, prospectos, proveedores y compañeros, sin discriminación ni acoso.",
    "Transparencia: precios, límites y condiciones claros antes de contratar.",
    "Confidencialidad: la información de cada cuenta es privada y se usa solo para el servicio.",
    "Legalidad: cumplimiento de las leyes de Costa Rica y de los derechos de terceros.",
])
seccion(doc, "2. Uso responsable de la inteligencia artificial", [
    "La IA ayuda a redactar y armar páginas, pero la persona revisa y responde por lo publicado.",
    "No se usa la IA para engañar, suplantar personas o marcas, ni para generar contenido ilegal o discriminatorio.",
    "No se genera spam ni se envían mensajes masivos sin consentimiento.",
    "Se respetan los derechos de autor y de imagen de las fotos, videos y textos utilizados.",
])
seccion(doc, "3. Relación con clientes y prospectos", [
    "Se pide y respeta el consentimiento para comunicaciones comerciales.",
    "No se presiona, acosa ni manipula a un prospecto. Se respeta la decisión de no recibir mensajes.",
    "Los datos de contacto se usan solo para el fin con el que fueron entregados.",
])
seccion(doc, "4. Conflictos de interés y regalos", [
    "Se declaran los conflictos de interés que puedan afectar una decisión.",
    "No se aceptan regalos o beneficios que comprometan la objetividad de una contratación.",
])
seccion(doc, "5. Protección de la información", [
    "El acceso a los datos se limita a lo necesario para el trabajo.",
    "No se comparte información de clientes fuera de la plataforma ni se reenvía a terceros no autorizados.",
    "Se reporta de inmediato cualquier pérdida, filtración o acceso indebido.",
])
seccion(doc, "6. Reporte de incumplimientos", [
    f"Cualquier persona puede reportar una conducta contraria a este código a {CORREO} o al WhatsApp {WHATSAPP}.",
    "El reporte se trata con confidencialidad y no se permite represalia contra quien reporta de buena fe.",
])
seccion(doc, "7. Consecuencias", [
    "El incumplimiento puede llevar a una advertencia, suspensión o terminación de la cuenta o del "
    "vínculo, según la gravedad y la legislación aplicable.",
])
pie(doc)
doc.save(SALIDA / "etica-c2me.docx")

print("Listo:", *[str(SALIDA / n) for n in ("terminos-c2me.docx", "privacidad-c2me.docx", "etica-c2me.docx")], sep="\n")
