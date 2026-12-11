package com.ventassoft.inventariomovil.data

data class EmpresaInfo(
    val nombreTienda: String = "VentasSoft / Cafeteria Soft",
    val sloganTienda: String = "Inventario Móvil"
)

data class UsuarioSession(
    val token: String,
    val usuario: String,
    val nombreCompleto: String,
    val esAdmin: Boolean = false
)

data class MonedaConfig(
    val monedaDefecto: String = "COP",
    val tasaCOP: Double = 4000.0,
    val tasaVES: Double = 820.0
)

data class Ubicacion(
    val id: Int,
    val nombre: String,
    val descripcion: String = "",
    val totalArticulos: Int = 0
)

data class Categoria(
    val id: Int,
    val nombre: String
)

data class TomaSesion(
    val id: Int,
    val codigo: String,
    val almacenId: Int,
    val ubicacionId: Int?,
    val ubicacionNombre: String?,
    val categoriaId: Int?,
    val categoriaNombre: String?,
    val modoCiego: Boolean,
    val estado: String,
    val observacion: String?,
    val usuarioNombre: String?,
    val totalArticulosContados: Int,
    val totalDiferenciasPositivas: Double,
    val totalDiferenciasNegativas: Double,
    val impactoFinancieroUSD: Double,
    val fechaInicio: String
)

data class TomaItem(
    val articuloId: Int,
    val codigo: String,
    val nombre: String,
    val categoriaNombre: String?,
    val ubicacionId: Int?,
    val ubicacionNombre: String?,
    val stockSistema: Double,
    val stockFisico: Double?,
    val diferencia: Double,
    val costoUnitarioUSD: Double,
    val precioVentaUSD: Double = 0.0,
    val precioVentaCOP: Double = 0.0,
    val precioVentaVES: Double = 0.0,
    val fechaVencimiento: String? = null,
    val impactoUSD: Double,
    val contado: Boolean
)

data class AdminEditResult(
    val mensaje: String,
    val articuloId: Int,
    val codigo: String,
    val nombre: String,
    val precioVentaUSD: Double,
    val precioVentaCOP: Double,
    val precioVentaVES: Double,
    val ubicacionId: Int?,
    val fechaVencimiento: String? = null,
    val etiquetaEncolada: Boolean
)

data class ConteoResult(
    val articuloId: Int,
    val codigo: String,
    val nombre: String,
    val stockSistema: Double,
    val stockFisico: Double,
    val diferencia: Double,
    val impactoUSD: Double,
    val ubicacionId: Int?,
    val precioVentaUSD: Double = 0.0,
    val precioVentaCOP: Double = 0.0,
    val precioVentaVES: Double = 0.0,
    val fechaVencimiento: String? = null,
    val etiquetaEncolada: Boolean = false
)
