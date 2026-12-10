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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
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
    ubicacionesIniciales: List<Ubicacion>,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var toma by remember { mutableStateOf<TomaSesion?>(null) }
    var items by remember { mutableStateOf<List<TomaItem>>(emptyList()) }
    var ubicaciones by remember { mutableStateOf(ubicacionesIniciales) }
    var loading by remember { mutableStateOf(true) }
    var statusBanner by remember { mutableStateOf<Pair<String, Boolean>?>(null) } // msg, isError

    var showCamera by remember { mutableStateOf(true) }
    var fastScanMode by remember { mutableStateOf(true) } // true = +1 automático, false = abrir diálogo cantidad
    var manualCode by remember { mutableStateOf("") }
    var searchQuery by remember { mutableStateOf("") }
    var filterTab by remember { mutableStateOf("TODOS") } // TODOS, PENDIENTES, CONTADOS, DIFERENCIAS

    var editingItem by remember { mutableStateOf<TomaItem?>(null) }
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
                statusBanner = Pair("✓ ${res.nombre} → Físico: ${formatQty(res.stockFisico)}", false)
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
                            enabled = editingItem == null && !showApplyConfirm,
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
        var qtyText by remember(it.articuloId) {
            mutableStateOf(if (it.contado) formatQty(it.stockFisico ?: 0.0) else "")
        }
        var selUbiId by remember(it.articuloId) { mutableStateOf(it.ubicacionId) }
        var ubiExpanded by remember { mutableStateOf(false) }

        AlertDialog(
            onDismissRequest = { editingItem = null },
            title = {
                Column {
                    Text(it.nombre, fontWeight = FontWeight.Black, fontSize = 15.sp)
                    Text("Cód: ${it.codigo}", fontSize = 11.sp, color = Color(0xFF64748B))
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (!ocultarSistema) {
                        Text("Stock en Sistema: ${formatQty(it.stockSistema)}", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = Color(0xFF334155))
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
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val parsed = qtyText.replace(",", ".").toDoubleOrNull()
                        if (parsed != null && parsed >= 0.0) {
                            scope.launch {
                                apiClient.registrarConteo(
                                    tomaId = tomaId,
                                    articuloId = it.articuloId,
                                    cantidad = parsed,
                                    modo = "FIJAR",
                                    ubicacionId = selUbiId,
                                    enviarUbicacion = true
                                ).onSuccess { res ->
                                    actualizarItemLocal(res)
                                    statusBanner = Pair("✓ ${res.nombre} actualizado a ${formatQty(res.stockFisico)}", false)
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
                TextButton(onClick = { editingItem = null }) { Text("Cancelar") }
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
