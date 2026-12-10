package com.ventassoft.inventariomovil.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ventassoft.inventariomovil.data.*
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SessionsScreen(
    apiClient: ApiClient,
    session: UsuarioSession,
    empresa: EmpresaInfo,
    onOpenSession: (Int, List<Ubicacion>) -> Unit,
    onLogout: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var sesiones by remember { mutableStateOf<List<TomaSesion>>(emptyList()) }
    var ubicaciones by remember { mutableStateOf<List<Ubicacion>>(emptyList()) }
    var categorias by remember { mutableStateOf<List<Categoria>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    var showNewDialog by remember { mutableStateOf(false) }
    var showNewUbicacionDialog by remember { mutableStateOf(false) }

    fun cargarTodo() {
        scope.launch {
            loading = true
            errorMsg = null
            apiClient.listarSesiones()
                .onSuccess { sesiones = it }
                .onFailure { errorMsg = it.message }
            apiClient.getUbicaciones().onSuccess { ubicaciones = it }
            apiClient.getCategorias().onSuccess { categorias = it }
            loading = false
        }
    }

    LaunchedEffect(Unit) { cargarTodo() }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(empresa.nombreTienda, fontSize = 16.sp, fontWeight = FontWeight.Black, color = Color.White)
                        Text("Hola, ${session.nombreCompleto}", fontSize = 11.sp, color = Color(0xFFA5B4FC))
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color(0xFF151529)),
                actions = {
                    IconButton(onClick = { showNewUbicacionDialog = true }) {
                        Icon(Icons.Default.AddLocationAlt, contentDescription = "Nueva Ubicación", tint = Color(0xFF38BDF8))
                    }
                    IconButton(onClick = { cargarTodo() }) {
                        Icon(Icons.Default.Refresh, contentDescription = "Recargar", tint = Color.White)
                    }
                    IconButton(onClick = onLogout) {
                        Icon(Icons.Default.Logout, contentDescription = "Salir", tint = Color(0xFFFCA5A5))
                    }
                }
            )
        },
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = { showNewDialog = true },
                containerColor = Color(0xFF4F46E5),
                contentColor = Color.White,
                icon = { Icon(Icons.Default.Add, contentDescription = null) },
                text = { Text("Nueva Toma", fontWeight = FontWeight.Bold) }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xFFF1F5F9))
                .padding(padding)
                .padding(14.dp)
        ) {
            if (errorMsg != null) {
                Card(
                    colors = CardDefaults.cardColors(containerColor = Color(0xFFFEE2E2)),
                    modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp)
                ) {
                    Text(
                        text = errorMsg!!,
                        color = Color(0xFFB91C1C),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(12.dp)
                    )
                }
            }

            if (loading) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = Color(0xFF4F46E5))
                }
            } else if (sesiones.isEmpty()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(Icons.Default.Inventory2, contentDescription = null, tint = Color(0xFF94A3B8), modifier = Modifier.size(56.dp))
                        Spacer(Modifier.height(8.dp))
                        Text("No hay tomas de inventario aún", fontWeight = FontWeight.Bold, color = Color(0xFF475569))
                        Text("Pulsa '+ Nueva Toma' para empezar a contar", fontSize = 12.sp, color = Color(0xFF64748B))
                    }
                }
            } else {
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    contentPadding = PaddingValues(bottom = 80.dp)
                ) {
                    items(sesiones, key = { it.id }) { s ->
                        val enProceso = s.estado == "EN_PROCESO"
                        Card(
                            shape = RoundedCornerShape(16.dp),
                            colors = CardDefaults.cardColors(containerColor = Color.White),
                            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onOpenSession(s.id, ubicaciones) }
                        ) {
                            Column(modifier = Modifier.padding(14.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(s.codigo, fontWeight = FontWeight.Black, fontSize = 15.sp, color = Color(0xFF3730A3))
                                    Surface(
                                        shape = RoundedCornerShape(20.dp),
                                        color = if (enProceso) Color(0xFFFEF3C7) else Color(0xFFD1FAE5)
                                    ) {
                                        Text(
                                            text = if (enProceso) "EN PROCESO" else s.estado,
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Black,
                                            color = if (enProceso) Color(0xFF92400E) else Color(0xFF065F46),
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                        )
                                    }
                                }

                                Spacer(Modifier.height(6.dp))

                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Default.LocationOn, contentDescription = null, tint = Color(0xFF0284C7), modifier = Modifier.size(15.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text(
                                        text = s.ubicacionNombre ?: "Todas las Ubicaciones",
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFF0F172A)
                                    )
                                    if (!s.categoriaNombre.isNullOrBlank()) {
                                        Text(" • ${s.categoriaNombre}", fontSize = 12.sp, color = Color(0xFF64748B))
                                    }
                                }

                                if (!s.observacion.isNullOrBlank()) {
                                    Text(s.observacion, fontSize = 12.sp, color = Color(0xFF475569), modifier = Modifier.padding(top = 4.dp))
                                }

                                Spacer(Modifier.height(8.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(
                                        text = "Contados: ${s.totalArticulosContados} art.",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = Color(0xFF334155)
                                    )
                                    Text(
                                        text = if (enProceso) "Tocar para contar →" else "Ver acta →",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFF4F46E5)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showNewDialog) {
        NewSessionDialog(
            ubicaciones = ubicaciones,
            categorias = categorias,
            onDismiss = { showNewDialog = false },
            onCreate = { almId, ubiId, catId, ciego, obs ->
                scope.launch {
                    apiClient.crearSesion(almId, ubiId, catId, ciego, obs)
                        .onSuccess { newId ->
                            showNewDialog = false
                            onOpenSession(newId, ubicaciones)
                        }
                        .onFailure {
                            errorMsg = it.message
                            showNewDialog = false
                        }
                }
            }
        )
    }

    if (showNewUbicacionDialog) {
        var nombreUbi by remember { mutableStateOf("") }
        var descUbi by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showNewUbicacionDialog = false },
            title = { Text("Nueva Ubicación Física", fontWeight = FontWeight.Black) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = nombreUbi,
                        onValueChange = { nombreUbi = it.uppercase() },
                        label = { Text("Nombre (ej: ESTANTE 1, NEVERA 1)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = descUbi,
                        onValueChange = { descUbi = it },
                        label = { Text("Descripción (opcional)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (nombreUbi.isNotBlank()) {
                            scope.launch {
                                apiClient.crearUbicacion(nombreUbi, descUbi)
                                    .onSuccess {
                                        showNewUbicacionDialog = false
                                        cargarTodo()
                                    }
                                    .onFailure { errorMsg = it.message }
                            }
                        }
                    }
                ) { Text("Crear") }
            },
            dismissButton = {
                TextButton(onClick = { showNewUbicacionDialog = false }) { Text("Cancelar") }
            }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NewSessionDialog(
    ubicaciones: List<Ubicacion>,
    categorias: List<Categoria>,
    onDismiss: () -> Unit,
    onCreate: (Int, Int?, Int?, Boolean, String) -> Unit
) {
    var almacenId by remember { mutableIntStateOf(4) }
    var selectedUbi by remember { mutableStateOf<Ubicacion?>(null) }
    var selectedCat by remember { mutableStateOf<Categoria?>(null) }
    var modoCiego by remember { mutableStateOf(false) }
    var observacion by remember { mutableStateOf("") }
    var ubiExpanded by remember { mutableStateOf(false) }
    var catExpanded by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Iniciar Toma de Inventario", fontWeight = FontWeight.Black, fontSize = 18.sp) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = almacenId == 4,
                        onClick = { almacenId = 4 },
                        label = { Text("Almacén Central") }
                    )
                    FilterChip(
                        selected = almacenId == 1,
                        onClick = { almacenId = 1 },
                        label = { Text("Sucursal") }
                    )
                }

                ExposedDropdownMenuBox(expanded = ubiExpanded, onExpandedChange = { ubiExpanded = !ubiExpanded }) {
                    OutlinedTextField(
                        value = selectedUbi?.nombre ?: "Todas las Ubicaciones",
                        onValueChange = {},
                        readOnly = true,
                        label = { Text("Ubicación Física") },
                        trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = ubiExpanded) },
                        modifier = Modifier.menuAnchor().fillMaxWidth()
                    )
                    ExposedDropdownMenu(expanded = ubiExpanded, onDismissRequest = { ubiExpanded = false }) {
                        DropdownMenuItem(
                            text = { Text("Todas las Ubicaciones") },
                            onClick = { selectedUbi = null; ubiExpanded = false }
                        )
                        ubicaciones.forEach { u ->
                            DropdownMenuItem(
                                text = { Text("${u.nombre} (${u.totalArticulos})") },
                                onClick = { selectedUbi = u; ubiExpanded = false }
                            )
                        }
                    }
                }

                ExposedDropdownMenuBox(expanded = catExpanded, onExpandedChange = { catExpanded = !catExpanded }) {
                    OutlinedTextField(
                        value = selectedCat?.nombre ?: "Todas las Categorías",
                        onValueChange = {},
                        readOnly = true,
                        label = { Text("Categoría") },
                        trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = catExpanded) },
                        modifier = Modifier.menuAnchor().fillMaxWidth()
                    )
                    ExposedDropdownMenu(expanded = catExpanded, onDismissRequest = { catExpanded = false }) {
                        DropdownMenuItem(
                            text = { Text("Todas las Categorías") },
                            onClick = { selectedCat = null; catExpanded = false }
                        )
                        categorias.forEach { c ->
                            DropdownMenuItem(
                                text = { Text(c.nombre) },
                                onClick = { selectedCat = c; catExpanded = false }
                            )
                        }
                    }
                }

                OutlinedTextField(
                    value = observacion,
                    onValueChange = { observacion = it },
                    label = { Text("Observación (ej: Nevera 1 mañana)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = modoCiego, onCheckedChange = { modoCiego = it })
                    Text("Conteo ciego (ocultar stock del sistema)", fontSize = 12.sp)
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onCreate(almacenId, selectedUbi?.id, selectedCat?.id, modoCiego, observacion) },
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF4F46E5))
            ) {
                Text("Comenzar")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancelar") }
        }
    )
}
