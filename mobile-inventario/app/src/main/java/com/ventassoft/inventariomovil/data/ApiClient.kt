package com.ventassoft.inventariomovil.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class ApiClient(context: Context) {
    private val prefs = context.getSharedPreferences("inventario_movil_prefs", Context.MODE_PRIVATE)
    private val jsonType = "application/json; charset=utf-8".toMediaType()

    private val client = OkHttpClient.Builder()
        .connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .build()

    fun getServerUrl(): String {
        return prefs.getString("server_url", "http://192.168.1.100:4000") ?: "http://192.168.1.100:4000"
    }

    fun setServerUrl(raw: String): String {
        var clean = raw.trim().removeSuffix("/")
        if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
            clean = "http://$clean"
        }
        if (!clean.substringAfter("://").contains(":")) {
            clean = "$clean:4000"
        }
        prefs.edit().putString("server_url", clean).apply()
        return clean
    }

    fun getSavedSession(): UsuarioSession? {
        val token = prefs.getString("jwt_token", null) ?: return null
        val usuario = prefs.getString("user_name", "") ?: ""
        val nombre = prefs.getString("user_fullname", usuario) ?: usuario
        return UsuarioSession(token, usuario, nombre)
    }

    fun saveSession(session: UsuarioSession) {
        prefs.edit()
            .putString("jwt_token", session.token)
            .putString("user_name", session.usuario)
            .putString("user_fullname", session.nombreCompleto)
            .apply()
    }

    fun clearSession() {
        prefs.edit()
            .remove("jwt_token")
            .remove("user_name")
            .remove("user_fullname")
            .apply()
    }

    private fun apiBase(): String = "${getServerUrl()}/api"

    private fun buildRequest(path: String, method: String = "GET", bodyJson: JSONObject? = null): Request {
        val builder = Request.Builder().url("${apiBase()}$path")
        val token = prefs.getString("jwt_token", null)
        if (!token.isNullOrBlank()) {
            builder.header("Authorization", "Bearer $token")
        }
        when (method) {
            "POST" -> builder.post((bodyJson?.toString() ?: "{}").toRequestBody(jsonType))
            "PUT" -> builder.put((bodyJson?.toString() ?: "{}").toRequestBody(jsonType))
            "DELETE" -> builder.delete()
            else -> builder.get()
        }
        return builder.build()
    }

    private fun parseError(body: String, fallback: String): String {
        return try {
            val obj = JSONObject(body)
            obj.optString("mensaje").ifBlank {
                obj.optString("message").ifBlank {
                    obj.optString("error").ifBlank { fallback }
                }
            }
        } catch (_: Exception) {
            fallback
        }
    }

    suspend fun getEmpresa(customUrl: String? = null): Result<EmpresaInfo> = withContext(Dispatchers.IO) {
        try {
            val base = if (customUrl != null) {
                var c = customUrl.trim().removeSuffix("/")
                if (!c.startsWith("http://") && !c.startsWith("https://")) c = "http://$c"
                if (!c.substringAfter("://").contains(":")) c = "$c:4000"
                "$c/api"
            } else apiBase()

            val req = Request.Builder().url("$base/config/empresa").get().build()
            client.newCall(req).execute().use { resp ->
                val text = resp.body?.string() ?: "{}"
                if (!resp.isSuccessful) return@withContext Result.failure(Exception("HTTP ${resp.code}"))
                val obj = JSONObject(text)
                Result.success(
                    EmpresaInfo(
                        nombreTienda = obj.optString("nombreTienda", "VentasSoft"),
                        sloganTienda = obj.optString("sloganTienda", "Inventario Móvil")
                    )
                )
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun login(usuario: String, password: String): Result<UsuarioSession> = withContext(Dispatchers.IO) {
        try {
            val body = JSONObject().apply {
                put("usuario", usuario.trim())
                put("password", password)
            }
            val req = Request.Builder()
                .url("${apiBase()}/auth/login")
                .post(body.toString().toRequestBody(jsonType))
                .build()
            client.newCall(req).execute().use { resp ->
                val text = resp.body?.string() ?: "{}"
                if (!resp.isSuccessful) {
                    return@withContext Result.failure(Exception(parseError(text, "Credenciales inválidas")))
                }
                val obj = JSONObject(text)
                val token = obj.optString("token")
                if (token.isBlank()) return@withContext Result.failure(Exception("El servidor no devolvió token"))
                val uObj = obj.optJSONObject("usuario")
                val uName = uObj?.optString("usuario", usuario) ?: usuario
                val fullName = uObj?.optString("nombreCompleto", uName)?.ifBlank { uName } ?: uName
                val session = UsuarioSession(token, uName, fullName)
                saveSession(session)
                Result.success(session)
            }
        } catch (e: Exception) {
            Result.failure(Exception("No se pudo conectar al servidor: ${e.message}"))
        }
    }

    suspend fun getUbicaciones(): Result<List<Ubicacion>> = withContext(Dispatchers.IO) {
        try {
            client.newCall(buildRequest("/ubicaciones")).execute().use { resp ->
                val text = resp.body?.string() ?: "[]"
                if (!resp.isSuccessful) return@withContext Result.failure(Exception(parseError(text, "Error cargando ubicaciones")))
                val arr = JSONArray(text)
                val list = mutableListOf<Ubicacion>()
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    list.add(
                        Ubicacion(
                            id = o.optInt("Id"),
                            nombre = o.optString("Nombre"),
                            descripcion = o.optString("Descripcion", ""),
                            totalArticulos = o.optInt("TotalArticulos", 0)
                        )
                    )
                }
                Result.success(list)
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun crearUbicacion(nombre: String, descripcion: String = ""): Result<Ubicacion> = withContext(Dispatchers.IO) {
        try {
            val body = JSONObject().apply {
                put("Nombre", nombre.trim().uppercase())
                put("Descripcion", descripcion.trim())
            }
            client.newCall(buildRequest("/ubicaciones", "POST", body)).execute().use { resp ->
                val text = resp.body?.string() ?: "{}"
                if (!resp.isSuccessful) return@withContext Result.failure(Exception(parseError(text, "Error creando ubicación")))
                val o = JSONObject(text)
                Result.success(Ubicacion(o.optInt("Id"), o.optString("Nombre"), o.optString("Descripcion", ""), 0))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun getCategorias(): Result<List<Categoria>> = withContext(Dispatchers.IO) {
        try {
            client.newCall(buildRequest("/categorias")).execute().use { resp ->
                val text = resp.body?.string() ?: "[]"
                if (!resp.isSuccessful) return@withContext Result.failure(Exception(parseError(text, "Error cargando categorías")))
                val arr = JSONArray(text)
                val list = mutableListOf<Categoria>()
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    list.add(Categoria(o.optInt("Id"), o.optString("Nombre")))
                }
                Result.success(list)
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun listarSesiones(): Result<List<TomaSesion>> = withContext(Dispatchers.IO) {
        try {
            client.newCall(buildRequest("/toma-inventario")).execute().use { resp ->
                val text = resp.body?.string() ?: "[]"
                if (!resp.isSuccessful) return@withContext Result.failure(Exception(parseError(text, "Error cargando sesiones")))
                val arr = JSONArray(text)
                val list = mutableListOf<TomaSesion>()
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    list.add(parseSesion(o))
                }
                Result.success(list)
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun crearSesion(
        almacenId: Int,
        ubicacionId: Int?,
        categoriaId: Int?,
        modoCiego: Boolean,
        observacion: String
    ): Result<Int> = withContext(Dispatchers.IO) {
        try {
            val body = JSONObject().apply {
                put("almacenId", almacenId)
                if (ubicacionId != null) put("ubicacionId", ubicacionId)
                if (categoriaId != null) put("categoriaId", categoriaId)
                put("modoCiego", modoCiego)
                put("observacion", observacion.trim())
            }
            client.newCall(buildRequest("/toma-inventario", "POST", body)).execute().use { resp ->
                val text = resp.body?.string() ?: "{}"
                if (!resp.isSuccessful) return@withContext Result.failure(Exception(parseError(text, "Error al iniciar toma")))
                val o = JSONObject(text)
                Result.success(o.optInt("Id"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun obtenerDetalle(tomaId: Int): Result<Pair<TomaSesion, List<TomaItem>>> = withContext(Dispatchers.IO) {
        try {
            client.newCall(buildRequest("/toma-inventario/$tomaId")).execute().use { resp ->
                val text = resp.body?.string() ?: "{}"
                if (!resp.isSuccessful) return@withContext Result.failure(Exception(parseError(text, "Error al cargar detalle")))
                val root = JSONObject(text)
                val toma = parseSesion(root.getJSONObject("toma"))
                val arr = root.optJSONArray("items") ?: JSONArray()
                val items = mutableListOf<TomaItem>()
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    val contado = o.optInt("Contado", 0) == 1
                    items.add(
                        TomaItem(
                            articuloId = o.optInt("ArticuloId"),
                            codigo = o.optString("Codigo", ""),
                            nombre = o.optString("Nombre", ""),
                            categoriaNombre = if (o.isNull("CategoriaNombre")) null else o.optString("CategoriaNombre"),
                            ubicacionId = if (o.isNull("UbicacionId")) null else o.optInt("UbicacionId"),
                            ubicacionNombre = if (o.isNull("UbicacionNombre")) null else o.optString("UbicacionNombre"),
                            stockSistema = o.optDouble("StockSistema", 0.0),
                            stockFisico = if (o.isNull("StockFisico") || !contado) null else o.optDouble("StockFisico", 0.0),
                            diferencia = o.optDouble("Diferencia", 0.0),
                            costoUnitarioUSD = o.optDouble("CostoUnitarioUSD", 0.0),
                            impactoUSD = o.optDouble("ImpactoUSD", 0.0),
                            contado = contado
                        )
                    )
                }
                Result.success(Pair(toma, items))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun registrarConteo(
        tomaId: Int,
        articuloId: Int? = null,
        codigo: String? = null,
        cantidad: Double,
        modo: String = "SUMAR",
        ubicacionId: Int? = null,
        enviarUbicacion: Boolean = false
    ): Result<ConteoResult> = withContext(Dispatchers.IO) {
        try {
            val body = JSONObject().apply {
                if (articuloId != null) put("articuloId", articuloId)
                if (!codigo.isNullOrBlank()) put("codigo", codigo.trim())
                put("cantidad", cantidad)
                put("modo", modo)
                if (enviarUbicacion) {
                    if (ubicacionId != null) put("ubicacionId", ubicacionId) else put("ubicacionId", JSONObject.NULL)
                }
            }
            client.newCall(buildRequest("/toma-inventario/$tomaId/contar", "POST", body)).execute().use { resp ->
                val text = resp.body?.string() ?: "{}"
                if (!resp.isSuccessful) return@withContext Result.failure(Exception(parseError(text, "Error al registrar conteo")))
                val o = JSONObject(text)
                Result.success(
                    ConteoResult(
                        articuloId = o.optInt("articuloId"),
                        codigo = o.optString("codigo", ""),
                        nombre = o.optString("nombre", ""),
                        stockSistema = o.optDouble("stockSistema", 0.0),
                        stockFisico = o.optDouble("stockFisico", 0.0),
                        diferencia = o.optDouble("diferencia", 0.0),
                        impactoUSD = o.optDouble("impactoUSD", 0.0),
                        ubicacionId = if (o.isNull("ubicacionId")) null else o.optInt("ubicacionId")
                    )
                )
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun aplicarToma(tomaId: Int): Result<String> = withContext(Dispatchers.IO) {
        try {
            client.newCall(buildRequest("/toma-inventario/$tomaId/aplicar", "POST")).execute().use { resp ->
                val text = resp.body?.string() ?: "{}"
                if (!resp.isSuccessful) return@withContext Result.failure(Exception(parseError(text, "Error al aplicar inventario")))
                val o = JSONObject(text)
                Result.success(o.optString("mensaje", "Inventario aplicado correctamente"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private fun parseSesion(o: JSONObject): TomaSesion {
        return TomaSesion(
            id = o.optInt("Id"),
            codigo = o.optString("Codigo", ""),
            almacenId = o.optInt("AlmacenId", 4),
            ubicacionId = if (o.isNull("UbicacionId")) null else o.optInt("UbicacionId"),
            ubicacionNombre = if (o.isNull("UbicacionNombre")) null else o.optString("UbicacionNombre"),
            categoriaId = if (o.isNull("CategoriaId")) null else o.optInt("CategoriaId"),
            categoriaNombre = if (o.isNull("CategoriaNombre")) null else o.optString("CategoriaNombre"),
            modoCiego = o.optBoolean("ModoCiego", false) || o.optInt("ModoCiego", 0) == 1,
            estado = o.optString("Estado", "EN_PROCESO"),
            observacion = if (o.isNull("Observacion")) null else o.optString("Observacion"),
            usuarioNombre = if (o.isNull("UsuarioNombre")) null else o.optString("UsuarioNombre"),
            totalArticulosContados = o.optInt("TotalArticulosContados", 0),
            totalDiferenciasPositivas = o.optDouble("TotalDiferenciasPositivas", 0.0),
            totalDiferenciasNegativas = o.optDouble("TotalDiferenciasNegativas", 0.0),
            impactoFinancieroUSD = o.optDouble("ImpactoFinancieroUSD", 0.0),
            fechaInicio = o.optString("FechaInicio", "")
        )
    }
}
