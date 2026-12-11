package com.ventassoft.inventariomovil.ui

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.ventassoft.inventariomovil.data.*
import kotlinx.coroutines.launch
import kotlin.math.abs

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CountingScreen(
    apiClient: ApiClient,
    tomaId: Int,
    esAdmin: Boolean = false,
    ubicacionesIniciales: List<Ubicacion>,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var toma by remember { mutableStateOf<TomaSesion?>(null) }
    var items by remember { mutableStateOf<List<TomaItem>>(emptyList()) }
    var ubicaciones by remember { mutableStateOf(ubicacionesIniciales) }
    var monedaConfig by remember { mutableStateOf(MonedaConfig()) }
    var modoAdminActivo by remember { mutableStateOf(esAdmin) }
    var adminEditItem by remember { mutableStateOf<TomaItem?>(null) }
    var loading by remember { mutableStateOf(true) }
    var statusBanner by remember { mutableStateOf<Pair<String, Boolean>?>(null) } // msg, isError

    var showCamera by remember { mutableStateOf(true) }
    var fastScanMode by remember { mutableStateOf(true) } // true = +1 automático, false = abrir diálogo cantidad
    var manualCode by remember { mutableStateOf("") }
    var searchQuery by remember { mutableStateOf("") }
    var filterTab by remember { mutableStateOf("TODOS") } // TODOS, PENDIENTES, CONTADOS, DIFERENCIAS

    var editingItem by remember { mutableStateOf<TomaItem?>(null) }
    var draftQtyByArticulo by remember { mutableStateOf<Pair<Int, String>?>(null) }
    var draftUbiByArticulo by remember { mutableStateOf<Pair<Int, Int?>?>(null) }
    var showApplyConfirm by remember { mutableStateOf(false) }
    var applying by remember { mutableStateOf(false) }

    var hasCameraPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        )
    }
    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        hasCameraPermission = granted
    }

    fun cargarDetalle() {
        scope.launch {
            loading = true
            apiClient.obtenerDetalle(tomaId)
                .onSuccess { (t, list) ->
                    toma = t
                    items = list
                }
                .onFailure {
                    statusBanner = Pair(it.message ?: "Error cargando detalle", true)
                }
            if (ubicaciones.isEmpty()) {
                apiClient.getUbicaciones().onSuccess { ubicaciones = it }
            }
            apiClient.getMonedasConfig().onSuccess { monedaConfig = it }
            loading = false
        }
    }

    LaunchedEffect(tomaId) {
        if (!hasCameraPermission) {
            permissionLauncher.launch(Manifest.permission.CAMERA)
        }
        cargarDetalle()
    }

    fun actualizarItemLocal(res: ConteoResult) {
        val existe = items.any { it.articuloId == res.articuloId }
        if (existe) {
            items = items.map { it ->
                if (it.articuloId == res.articuloId) {
                    val ubiNom = ubicaciones.firstOrNull { u -> u.id == res.ubicacionId }?.nombre ?: it.ubicacionNombre
                    it.copy(
                        stockSistema = res.stockSistema,
                        stockFisico = res.stockFisico,
                        diferencia = res.diferencia,
                        impactoUSD = res.impactoUSD,
                        ubicacionId = res.ubicacionId,
                        ubicacionNombre = ubiNom,
                        fechaVencimiento = res.fechaVencimiento ?: it.fechaVencimiento,
                        contado = true
                    )
                } else it
            }
        } else {
            cargarDetalle()
        }
    }

    fun procesarCodigo(rawInput: String) {
        val t = toma ?: return
        if (t.estado != "EN_PROCESO") return
        val raw = rawInput.trim()
        if (raw.isBlank()) return

        var cant = 1.0
        var cod = raw
        if (raw.contains("*")) {
            val parts = raw.split("*", limit = 2)
            val parsed = parts[0].replace(",", ".").toDoubleOrNull()
            if (parsed != null && parsed > 0 && parts.size == 2 && parts[1].isNotBlank()) {
                cant = parsed
                cod = parts[1].trim()
            }
        }

        if (!fastScanMode && !raw.contains("*")) {
            val found = items.firstOrNull { it.codigo.equals(cod, ignoreCase = true) }
            if (found != null) {
                editingItem = found
                return
            }
        }

        scope.launch {
            apiClient.registrarConteo(
                tomaId = tomaId,
                codigo = cod,
                cantidad = cant,
                modo = "SUMAR"
            ).onSuccess { res ->
                actualizarItemLocal(res)
                val pvpTxt = if (esAdmin && modoAdminActivo) {
                    " | PVP: ${formatPrecioDisplay(res.precioVentaUSD, res.precioVentaCOP, res.precioVentaVES, monedaConfig)}"
                } else ""
                statusBanner = Pair("✓ ${res.nombre} → Físico: ${formatQty(res.stockFisico)}$pvpTxt", false)
            }.onFailure { err ->
                statusBanner = Pair(err.message ?: "Código \"$cod\" no encontrado", true)
            }
        }
    }

    val enProceso = toma?.estado == "EN_PROCESO"
    val ocultarSistema = (toma?.modoCiego == true) && enProceso
    val totalContados = items.count { it.contado }

    val filteredItems = remember(items, searchQuery, filterTab) {
        val q = searchQuery.trim().lowercase()
        items.filter { it ->
            val matchQ = q.isBlank() ||
                it.nombre.lowercase().contains(q) ||
                it.codigo.lowercase().contains(q) ||
                (it.ubicacionNombre ?: "").lowercase().contains(q)
            val matchTab = when (filterTab) {
                "PENDIENTES" -> !it.contado
                "CONTADOS" -> it.contado
                "DIFERENCIAS" -> it.contado && abs(it.diferencia) > 0.0001
                else -> true
            }
            matchQ && matchTab
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Volver", tint = Color.White)
                    }
                },
                title = {
                    Column {
                        Text(toma?.codigo ?: "Cargando...", fontSize = 15.sp, fontWeight = FontWeight.Black, color = Color.White)
                        Text(
                            text = "${toma?.ubicacionNombre ?: "Todas"} • $totalContados/${items.size} contados",
                            fontSize = 11.sp,
                            color = Color(0xFFA5B4FC)
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color(0xFF151529)),
                actions = {
                    if (esAdmin && enProceso) {
                        IconButton(onClick = { modoAdminActivo = !modoAdminActivo }) {
                            Icon(
                                imageVector = Icons.Default.AdminPanelSettings,
                                contentDescription = "Modo Admin",
                                tint = if (modoAdminActivo) Color(0xFFFBBF24) else Color(0xFF94A3B8)
                            )
                        }
                    }
                    if (enProceso) {
                        IconButton(onClick = { showCamera = !showCamera }) {
                            Icon(
                                imageVector = if (showCamera) Icons.Default.VideocamOff else Icons.Default.QrCodeScanner,
                                contentDescription = "Cámara",
                                tint = if (showCamera) Color(0xFF34D399) else Color.White
                            )
                        }
                        TextButton(
                            onClick = { showApplyConfirm = true },
                            enabled = !applying && totalContados > 0
                        ) {
                            Text("APLICAR", color = Color(0xFF34D399), fontWeight = FontWeight.Black, fontSize = 12.sp)
                        }
                    }
                }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xFFF1F5F9))
                .padding(padding)
        ) {
            // Banner de estado del último escaneo / error
            if (statusBanner != null) {
                val (msg, isErr) = statusBanner!!
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(if (isErr) Color(0xFFDC2626) else Color(0xFF059669))
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(msg, color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                    IconButton(onClick = { statusBanner = null }, modifier = Modifier.size(22.dp)) {
                        Icon(Icons.Default.Close, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                    }
                }
            }

            // Cámara nativa ML Kit (solo en proceso)
            if (enProceso && showCamera) {
                Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                    if (hasCameraPermission) {
                        BarcodeScannerView(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(165.dp),
                            enabled = editingItem == null && adminEditItem == null && !showApplyConfirm,
                            onBarcodeDetected = { code -> procesarCodigo(code) }
                        )
                    } else {
                        Button(
                            onClick = { permissionLauncher.launch(Manifest.permission.CAMERA) },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Conceder permiso de cámara para escanear")
                        }
                    }

                    Spacer(Modifier.height(6.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        FilterChip(
                            selected = fastScanMode,
                            onClick = { fastScanMode = true },
                            label = { Text("Escaneo +1 Rápido", fontSize = 11.sp) }
                        )
                        FilterChip(
                            selected = !fastScanMode,
                            onClick = { fastScanMode = false },
                            label = { Text("Preguntar Cantidad", fontSize = 11.sp) }
                        )
                    }
                }
            }

            // Entrada manual de código / pistola Bluetooth + búsqueda
            if (enProceso) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = manualCode,
                        onValueChange = { manualCode = it },
                        placeholder = { Text("Código o 12*CODIGO...", fontSize = 12.sp) },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                        keyboardActions = KeyboardActions(onDone = {
                            procesarCodigo(manualCode)
                            manualCode = ""
                        }),
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                        colors = OutlinedTextFieldDefaults.colors(focusedContainerColor = Color.White, unfocusedContainerColor = Color.White)
                    )
                    Button(
                        onClick = {
                            procesarCodigo(manualCode)
                            manualCode = ""
                        },
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF4F46E5))
                    ) {
                        Text("+ Contar", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                }
            }

            // Buscador y chips de filtro
            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                placeholder = { Text("Filtrar lista por nombre, código o estante...", fontSize = 12.sp) },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, modifier = Modifier.size(18.dp)) },
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 4.dp),
                shape = RoundedCornerShape(12.dp),
                colors = OutlinedTextFieldDefaults.colors(focusedContainerColor = Color.White, unfocusedContainerColor = Color.White)
            )

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                listOf("TODOS" to "Todos", "PENDIENTES" to "Pend.", "CONTADOS" to "Contados", "DIFERENCIAS" to "Dif.").forEach { (key, label) ->
                    FilterChip(
                        selected = filterTab == key,
                        onClick = { filterTab = key },
                        label = { Text(label, fontSize = 11.sp) }
                    )
                }
            }

            // Lista de artículos
            if (loading) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = Color(0xFF4F46E5))
                }
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(filteredItems, key = { it.articuloId }) { item ->
                        val hasDiff = item.contado && abs(item.diferencia) > 0.0001
                        val cardBg = when {
                            !item.contado -> Color.White
                            hasDiff && !ocultarSistema -> Color(0xFFFFFBEB)
                            else -> Color(0xFFECFDF5)
                        }

                        Card(
                            shape = RoundedCornerShape(14.dp),
                            colors = CardDefaults.cardColors(containerColor = cardBg),
                            elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable(enabled = enProceso) { editingItem = item }
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                    Text(item.nombre, fontWeight = FontWeight.Bold, fontSize = 13.sp, color = Color(0xFF0F172A))
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text(item.codigo, fontSize = 11.sp, color = Color(0xFF64748B))
                                        if (!item.ubicacionNombre.isNullOrBlank()) {
                                            Text(" • 📍 ${item.ubicacionNombre}", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF0369A1))
                                        }
                                    }
                                    if (!ocultarSistema) {
                                        Text(
                                            text = "Sistema: ${formatQty(item.stockSistema)}",
                                            fontSize = 11.sp,
                                            color = Color(0xFF475569)
                                        )
                                    }
                                    if (esAdmin && modoAdminActivo) {
                                        Text(
                                            text = "PVP: ${formatPrecioDisplay(item.precioVentaUSD, item.precioVentaCOP, item.precioVentaVES, monedaConfig)}",
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Black,
                                            color = Color(0xFFB45309)
                                        )
                                    }
                                }

                                Column(horizontalAlignment = Alignment.End) {
                                    Text(
                                        text = if (item.contado) formatQty(item.stockFisico ?: 0.0) else "—",
                                        fontSize = 18.sp,
                                        fontWeight = FontWeight.Black,
                                        color = if (item.contado) Color(0xFF1E293B) else Color(0xFF94A3B8)
                                    )
                                    if (item.contado && !ocultarSistema) {
                                        val diff = item.diferencia
                                        Text(
                                            text = if (abs(diff) < 0.0001) "OK" else if (diff > 0) "+${formatQty(diff)}" else formatQty(diff),
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Black,
                                            color = if (abs(diff) < 0.0001) Color(0xFF059669) else if (diff > 0) Color(0xFF047857) else Color(0xFFDC2626)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // Diálogo rápido de conteo manual + cambio de ubicación física
    if (editingItem != null) {
        val it = editingItem!!
        var qtyText by remember(it.articuloId, draftQtyByArticulo) {
            val saved = if (draftQtyByArticulo?.first == it.articuloId) draftQtyByArticulo?.second else null
            mutableStateOf(saved ?: if (it.contado) formatQty(it.stockFisico ?: 0.0) else "")
        }
        var selUbiId by remember(it.articuloId, draftUbiByArticulo) {
            val hasSaved = draftUbiByArticulo?.first == it.articuloId
            mutableStateOf(if (hasSaved) draftUbiByArticulo?.second else it.ubicacionId)
        }
        var fechaVencText by remember(it.articuloId) {
            mutableStateOf(isoToDisplayDate(it.fechaVencimiento))
        }
        var generarEtiquetaCheck by remember(it.articuloId) { mutableStateOf(false) }
        var cantEtiquetasText by remember(it.articuloId) { mutableStateOf("") }
        var ubiExpanded by remember { mutableStateOf(false) }

        AlertDialog(
            onDismissRequest = {
                draftQtyByArticulo = null
                draftUbiByArticulo = null
                editingItem = null
            },
            title = {
                Column {
                    Text(it.nombre, fontWeight = FontWeight.Black, fontSize = 15.sp)
                    Text("Cód: ${it.codigo}", fontSize = 11.sp, color = Color(0xFF64748B))
                }
            },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    if (!ocultarSistema) {
                        Text("Stock en Sistema: ${formatQty(it.stockSistema)}", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = Color(0xFF334155))
                    }
                    if (esAdmin && modoAdminActivo) {
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = Color(0xFFFEF3C7),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = "Precio de Venta actual: ${formatPrecioDisplay(it.precioVentaUSD, it.precioVentaCOP, it.precioVentaVES, monedaConfig)}",
                                fontWeight = FontWeight.Black,
                                fontSize = 12.sp,
                                color = Color(0xFF92400E),
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                            )
                        }
                    }

                    OutlinedTextField(
                        value = qtyText,
                        onValueChange = { qtyText = it },
                        label = { Text("Cantidad Física Contada") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(-1.0 to "-1", 1.0 to "+1", 5.0 to "+5", 10.0 to "+10").forEach { (delta, lbl) ->
                            OutlinedButton(
                                onClick = {
                                    val cur = qtyText.replace(",", ".").toDoubleOrNull() ?: 0.0
                                    val next = (cur + delta).coerceAtLeast(0.0)
                                    qtyText = formatQty(next)
                                },
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text(lbl, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }

                    ExposedDropdownMenuBox(expanded = ubiExpanded, onExpandedChange = { ubiExpanded = !ubiExpanded }) {
                        val ubiName = ubicaciones.firstOrNull { u -> u.id == selUbiId }?.nombre ?: "Sin Ubicación"
                        OutlinedTextField(
                            value = ubiName,
                            onValueChange = {},
                            readOnly = true,
                            label = { Text("Ubicación Física") },
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = ubiExpanded) },
                            modifier = Modifier.menuAnchor().fillMaxWidth()
                        )
                        ExposedDropdownMenu(expanded = ubiExpanded, onDismissRequest = { ubiExpanded = false }) {
                            DropdownMenuItem(text = { Text("Sin Ubicación") }, onClick = { selUbiId = null; ubiExpanded = false })
                            ubicaciones.forEach { u ->
                                DropdownMenuItem(text = { Text(u.nombre) }, onClick = { selUbiId = u.id; ubiExpanded = false })
                            }
                        }
                    }

                    // Fecha de Vencimiento editable (formato DD/MM/AAAA)
                    OutlinedTextField(
                        value = fechaVencText,
                        onValueChange = { fechaVencText = it },
                        label = { Text("Fecha Vencimiento (DD/MM/AAAA)") },
                        placeholder = { Text("Ej: 31/12/2027 (vacío = sin fecha)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    // Checkbox para generar etiqueta a voluntad (productos sin etiqueta)
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = if (generarEtiquetaCheck) Color(0xFFECFDF5) else Color(0xFFF8FAFC),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { generarEtiquetaCheck = !generarEtiquetaCheck }
                            ) {
                                Checkbox(
                                    checked = generarEtiquetaCheck,
                                    onCheckedChange = { generarEtiquetaCheck = it }
                                )
                                Text(
                                    text = "Generar etiqueta para este artículo",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (generarEtiquetaCheck) Color(0xFF065F46) else Color(0xFF334155)
                                )
                            }
                            if (generarEtiquetaCheck) {
                                OutlinedTextField(
                                    value = cantEtiquetasText,
                                    onValueChange = { cantEtiquetasText = it.filter { ch -> ch.isDigit() } },
                                    label = { Text("Cant. etiquetas (vacío = cant. contada)") },
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    singleLine = true,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 4.dp, vertical = 4.dp)
                                )
                            }
                        }
                    }

                    if (esAdmin && modoAdminActivo) {
                        HorizontalDivider(color = Color(0xFFE2E8F0))
                        OutlinedButton(
                            onClick = {
                                val target = it
                                // Preservar el borrador de cantidad y ubicación para no perderlo al regresar
                                draftQtyByArticulo = Pair(target.articuloId, qtyText)
                                draftUbiByArticulo = Pair(target.articuloId, selUbiId)
                                editingItem = null
                                adminEditItem = target
                            },
                            modifier = Modifier.fillMaxWidth(),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFFB45309))
                        ) {
                            Icon(Icons.Default.Edit, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Editar Precio / Nombre / Código (Admin)", fontSize = 12.sp, fontWeight = FontWeight.Black)
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val parsed = qtyText.replace(",", ".").toDoubleOrNull()
                        if (parsed != null && parsed >= 0.0) {
                            val fvOriginalDisplay = isoToDisplayDate(it.fechaVencimiento)
                            val cambioFv = fechaVencText.trim() != fvOriginalDisplay.trim()
                            val cantEtiqFinal = cantEtiquetasText.toIntOrNull() ?: parsed.toInt().coerceAtLeast(1)
                            scope.launch {
                                apiClient.registrarConteo(
                                    tomaId = tomaId,
                                    articuloId = it.articuloId,
                                    cantidad = parsed,
                                    modo = "FIJAR",
                                    ubicacionId = selUbiId,
                                    enviarUbicacion = true,
                                    fechaVencimiento = fechaVencText.trim(),
                                    enviarFechaVencimiento = cambioFv,
                                    generarEtiqueta = generarEtiquetaCheck,
                                    cantidadEtiquetas = if (generarEtiquetaCheck) cantEtiqFinal else null
                                ).onSuccess { res ->
                                    actualizarItemLocal(res)
                                    val etiqMsg = if (res.etiquetaEncolada) " + Etiqueta encolada" else ""
                                    statusBanner = Pair("✓ ${res.nombre} actualizado a ${formatQty(res.stockFisico)}$etiqMsg", false)
                                    draftQtyByArticulo = null
                                    draftUbiByArticulo = null
                                    editingItem = null
                                }.onFailure { err ->
                                    statusBanner = Pair(err.message ?: "Error al guardar", true)
                                }
                            }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF4F46E5))
                ) { Text("Guardar") }
            },
            dismissButton = {
                TextButton(onClick = {
                    draftQtyByArticulo = null
                    draftUbiByArticulo = null
                    editingItem = null
                }) { Text("Cancelar") }
            }
        )
    }

    // Diálogo MODO ADMINISTRADOR: corregir Nombre, Código, Precio y enviar a cola de Etiquetas por Reemplazo
    if (adminEditItem != null) {
        val it = adminEditItem!!
        val ubiBorrador = if (draftUbiByArticulo?.first == it.articuloId) draftUbiByArticulo?.second else it.ubicacionId
        val qtyBorradorNum = if (draftQtyByArticulo?.first == it.articuloId) {
            draftQtyByArticulo?.second?.replace(",", ".")?.toDoubleOrNull()
        } else null
        var editNombre by remember(it.articuloId) { mutableStateOf(it.nombre) }
        var editCodigo by remember(it.articuloId) { mutableStateOf(it.codigo) }
        var editMoneda by remember(it.articuloId) { mutableStateOf(monedaConfig.monedaDefecto) }
        val precioInicial = when (monedaConfig.monedaDefecto) {
            "COP" -> if (it.precioVentaCOP > 0) it.precioVentaCOP.toLong().toString() else ""
            "VES" -> if (it.precioVentaVES > 0) String.format("%.2f", it.precioVentaVES) else ""
            else -> if (it.precioVentaUSD > 0) String.format("%.2f", it.precioVentaUSD) else ""
        }
        var editPrecio by remember(it.articuloId) { mutableStateOf(precioInicial) }
        var editFechaVenc by remember(it.articuloId) { mutableStateOf(isoToDisplayDate(it.fechaVencimiento)) }
        var enviarEtiqueta by remember(it.articuloId) { mutableStateOf(true) }
        val cantSugerida = ((qtyBorradorNum ?: it.stockFisico ?: it.stockSistema).toInt()).coerceAtLeast(1)
        var editCantEtiquetas by remember(it.articuloId) { mutableStateOf(cantSugerida.toString()) }
        var guardandoAdmin by remember { mutableStateOf(false) }

        AlertDialog(
            onDismissRequest = {
                if (!guardandoAdmin) {
                    val volverA = it
                    adminEditItem = null
                    editingItem = volverA
                }
            },
            title = {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.AdminPanelSettings, contentDescription = null, tint = Color(0xFFD97706))
                    Spacer(Modifier.width(6.dp))
                    Text("Corrección Admin", fontWeight = FontWeight.Black, fontSize = 16.sp)
                }
            },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = editNombre,
                        onValueChange = { editNombre = it.uppercase() },
                        label = { Text("Descripción / Nombre") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = editCodigo,
                        onValueChange = { editCodigo = it.uppercase() },
                        label = { Text("Código de Barras") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("COP", "USD", "VES").forEach { mon ->
                            FilterChip(
                                selected = editMoneda == mon,
                                onClick = {
                                    editMoneda = mon
                                    editPrecio = when (mon) {
                                        "COP" -> if (it.precioVentaCOP > 0) it.precioVentaCOP.toLong().toString() else ""
                                        "VES" -> if (it.precioVentaVES > 0) String.format("%.2f", it.precioVentaVES) else ""
                                        else -> if (it.precioVentaUSD > 0) String.format("%.2f", it.precioVentaUSD) else ""
                                    }
                                },
                                label = { Text(mon, fontSize = 11.sp, fontWeight = FontWeight.Bold) }
                            )
                        }
                    }
                    OutlinedTextField(
                        value = editPrecio,
                        onValueChange = { editPrecio = it },
                        label = { Text("Precio de Venta ($editMoneda)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = editFechaVenc,
                        onValueChange = { editFechaVenc = it },
                        label = { Text("Fecha Vencimiento (DD/MM/AAAA)") },
                        placeholder = { Text("Ej: 31/12/2027") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = enviarEtiqueta, onCheckedChange = { enviarEtiqueta = it })
                        Text("Dejar etiqueta lista para reemplazo", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                    if (enviarEtiqueta) {
                        OutlinedTextField(
                            value = editCantEtiquetas,
                            onValueChange = { editCantEtiquetas = it.filter { ch -> ch.isDigit() } },
                            label = { Text("Cantidad de etiquetas a imprimir") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            },
            confirmButton = {
                Button(
                    enabled = !guardandoAdmin && editNombre.isNotBlank() && editCodigo.isNotBlank(),
                    onClick = {
                        guardandoAdmin = true
                        val pVal = editPrecio.replace(",", ".").toDoubleOrNull()
                        val cEtiq = editCantEtiquetas.toIntOrNull()?.coerceAtLeast(1) ?: 1
                        scope.launch {
                            apiClient.corregirArticuloAdmin(
                                articuloId = it.articuloId,
                                nombre = editNombre,
                                codigo = editCodigo,
                                precioVenta = pVal,
                                monedaPrecio = editMoneda,
                                ubicacionId = ubiBorrador,
                                fechaVencimiento = editFechaVenc.trim(),
                                enviarEtiqueta = enviarEtiqueta,
                                cantidadEtiquetas = cEtiq
                            ).onSuccess { res ->
                                val updatedItem = it.copy(
                                    nombre = res.nombre,
                                    codigo = res.codigo,
                                    precioVentaUSD = res.precioVentaUSD,
                                    precioVentaCOP = res.precioVentaCOP,
                                    precioVentaVES = res.precioVentaVES,
                                    ubicacionId = res.ubicacionId,
                                    ubicacionNombre = ubicaciones.firstOrNull { u -> u.id == res.ubicacionId }?.nombre ?: it.ubicacionNombre,
                                    fechaVencimiento = res.fechaVencimiento
                                )
                                items = items.map { row ->
                                    if (row.articuloId == res.articuloId) updatedItem else row
                                }
                                statusBanner = Pair("✓ ${res.mensaje}", false)
                                adminEditItem = null
                                // Volver al diálogo de conteo manteniendo intacta la cantidad y ubicación que ya tenía
                                editingItem = updatedItem
                            }.onFailure { err ->
                                statusBanner = Pair(err.message ?: "Error al corregir artículo", true)
                            }
                            guardandoAdmin = false
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFD97706))
                ) { Text(if (guardandoAdmin) "Guardando..." else "Guardar y Encolar") }
            },
            dismissButton = {
                TextButton(enabled = !guardandoAdmin, onClick = {
                    val volverA = it
                    adminEditItem = null
                    editingItem = volverA
                }) { Text("Volver al Conteo") }
            }
        )
    }

    if (showApplyConfirm) {
        AlertDialog(
            onDismissRequest = { showApplyConfirm = false },
            title = { Text("Aplicar Toma al Stock", fontWeight = FontWeight.Black) },
            text = {
                Text("Se actualizará el stock en almacén con los $totalContados artículo(s) contados. ¿Deseas finalizar y aplicar ahora?")
            },
            confirmButton = {
                Button(
                    onClick = {
                        showApplyConfirm = false
                        applying = true
                        scope.launch {
                            apiClient.aplicarToma(tomaId)
                                .onSuccess { msg ->
                                    statusBanner = Pair(msg, false)
                                    cargarDetalle()
                                }
                                .onFailure { err ->
                                    statusBanner = Pair(err.message ?: "Error aplicando inventario", true)
                                }
                            applying = false
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669))
                ) { Text("Sí, Aplicar") }
            },
            dismissButton = {
                TextButton(onClick = { showApplyConfirm = false }) { Text("Seguir Contando") }
            }
        )
    }
}

private fun formatQty(v: Double): String {
    return if (v % 1.0 == 0.0) v.toLong().toString() else String.format("%.2f", v)
}

private fun isoToDisplayDate(iso: String?): String {
    if (iso.isNullOrBlank()) return ""
    val clean = iso.trim().take(10)
    val parts = clean.split("-")
    return if (parts.size == 3 && parts[0].length == 4) {
        "${parts[2]}/${parts[1]}/${parts[0]}"
    } else clean
}

private fun formatPrecioDisplay(usd: Double, cop: Double, ves: Double, cfg: MonedaConfig): String {
    return when (cfg.monedaDefecto.uppercase()) {
        "COP" -> {
            val valCop = if (cop > 0) cop else usd * cfg.tasaCOP
            "COP\$ ${String.format("%,.0f", valCop)} (\$${String.format("%.2f", usd)})"
        }
        "VES" -> {
            val valVes = if (ves > 0) ves else usd * cfg.tasaVES
            "Bs. ${String.format("%,.2f", valVes)} (\$${String.format("%.2f", usd)})"
        }
        else -> "\$${String.format("%.2f", usd)} USD"
    }
}
