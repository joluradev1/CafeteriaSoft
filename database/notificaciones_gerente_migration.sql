/*
  VentasSoft — Migración para Notificaciones de Cierre de Caja a Gerencia (Correo y WhatsApp)
  Inserta las claves de configuración necesarias en ConfiguracionSistema si aún no existen.
*/

DECLARE @Configs TABLE (Clave NVARCHAR(100), Valor NVARCHAR(MAX), Descripcion NVARCHAR(255));

INSERT INTO @Configs (Clave, Valor, Descripcion) VALUES
('NOTIFICACIONES_CIERRE_ACTIVO', '1', 'Activa o desactiva el envío automático de reportes al cerrar caja'),
('GERENTE_EMAIL', '', 'Correo electrónico de la gerencia para recibir reportes de cierre'),
('GERENTE_WHATSAPP', '', 'Número de WhatsApp de la gerencia (con código de país, ej: +584121234567)'),
('SMTP_HOST', '', 'Servidor SMTP para envío de correos (ej: smtp.gmail.com)'),
('SMTP_PORT', '587', 'Puerto SMTP (587 para TLS/STARTTLS, 465 para SSL)'),
('SMTP_USER', '', 'Usuario o correo remitente SMTP'),
('SMTP_PASS', '', 'Contraseña o App Password del correo remitente'),
('SMTP_SECURE', '0', 'Conexión SSL directa (1 = SSL puerto 465, 0 = TLS puerto 587)'),
('SMTP_FROM_NAME', 'VentasSoft - Notificaciones', 'Nombre visible del remitente en los correos'),
('WHATSAPP_API_URL', '', 'URL del endpoint de la API de WhatsApp para envío en segundo plano'),
('WHATSAPP_API_TOKEN', '', 'Token o clave de autorización de la API de WhatsApp');

MERGE dbo.ConfiguracionSistema AS target
USING @Configs AS source
ON (target.Clave = source.Clave)
WHEN NOT MATCHED THEN
    INSERT (Clave, Valor, Descripcion, FechaActualizacion)
    VALUES (source.Clave, source.Valor, source.Descripcion, GETDATE());

PRINT 'Configuraciones de notificaciones de cierre de caja registradas exitosamente.';
GO
