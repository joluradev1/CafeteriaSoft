package com.ventassoft.inventariomovil.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ventassoft.inventariomovil.data.ApiClient
import com.ventassoft.inventariomovil.data.EmpresaInfo
import com.ventassoft.inventariomovil.data.UsuarioSession
import kotlinx.coroutines.launch

@Composable
fun LoginScreen(
    apiClient: ApiClient,
    onLoginSuccess: (UsuarioSession, EmpresaInfo) -> Unit
) {
    val scope = rememberCoroutineScope()
    var serverIp by remember { mutableStateOf(apiClient.getServerUrl()) }
    var usuario by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var empresa by remember { mutableStateOf(EmpresaInfo()) }

    var testingConn by remember { mutableStateOf(false) }
    var connMsg by remember { mutableStateOf<String?>(null) }
    var connOk by remember { mutableStateOf<Boolean?>(null) }

    var loading by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        apiClient.getEmpresa().onSuccess {
            empresa = it
            connOk = true
            connMsg = "Conectado a: ${it.nombreTienda}"
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(Color(0xFF151529), Color(0xFF1E1E3F))
                )
            )
            .padding(20.dp),
        contentAlignment = Alignment.Center
    ) {
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState()),
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White)
        ) {
            Column(
                modifier = Modifier.padding(22.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Box(
                    modifier = Modifier
                        .size(56.dp)
                        .background(Color(0xFF4F46E5), RoundedCornerShape(16.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Default.QrCodeScanner,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(30.dp)
                    )
                }

                Spacer(Modifier.height(12.dp))
                Text(
                    text = empresa.nombreTienda,
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Black,
                    color = Color(0xFF1E293B)
                )
                Text(
                    text = "INVENTARIO MÓVIL • v1.3.0",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF64748B)
                )

                Spacer(Modifier.height(20.dp))

                // Configuración de IP del servidor
                OutlinedTextField(
                    value = serverIp,
                    onValueChange = {
                        serverIp = it
                        connOk = null
                        connMsg = null
                    },
                    label = { Text("IP del Servidor (ej: 192.168.1.100:4000)") },
                    leadingIcon = { Icon(Icons.Default.Dns, contentDescription = null) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp)
                )

                Spacer(Modifier.height(8.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    TextButton(
                        onClick = {
                            scope.launch {
                                testingConn = true
                                connMsg = null
                                val cleanUrl = apiClient.setServerUrl(serverIp)
                                serverIp = cleanUrl
                                apiClient.getEmpresa(cleanUrl)
                                    .onSuccess {
                                        empresa = it
                                        connOk = true
                                        connMsg = "Conectado a ${it.nombreTienda}"
                                    }
                                    .onFailure {
                                        connOk = false
                                        connMsg = "Sin respuesta del servidor"
                                    }
                                testingConn = false
                            }
                        },
                        enabled = !testingConn
                    ) {
                        Icon(Icons.Default.Wifi, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(if (testingConn) "Probando..." else "Probar Conexión", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }

                    if (connMsg != null) {
                        Text(
                            text = connMsg!!,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (connOk == true) Color(0xFF059669) else Color(0xFFDC2626)
                        )
                    }
                }

                HorizontalDivider(modifier = Modifier.padding(vertical = 12.dp), color = Color(0xFFE2E8F0))

                OutlinedTextField(
                    value = usuario,
                    onValueChange = { usuario = it },
                    label = { Text("Usuario") },
                    leadingIcon = { Icon(Icons.Default.Person, contentDescription = null) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp)
                )

                Spacer(Modifier.height(12.dp))

                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = { Text("Contraseña") },
                    leadingIcon = { Icon(Icons.Default.Lock, contentDescription = null) },
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp)
                )

                if (errorMsg != null) {
                    Spacer(Modifier.height(12.dp))
                    Text(
                        text = errorMsg!!,
                        color = Color(0xFFDC2626),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                }

                Spacer(Modifier.height(18.dp))

                Button(
                    onClick = {
                        scope.launch {
                            if (usuario.isBlank() || password.isBlank()) {
                                errorMsg = "Ingresa usuario y contraseña"
                                return@launch
                            }
                            loading = true
                            errorMsg = null
                            val cleanUrl = apiClient.setServerUrl(serverIp)
                            serverIp = cleanUrl
                            apiClient.getEmpresa(cleanUrl).onSuccess { empresa = it }
                            apiClient.login(usuario, password)
                                .onSuccess { session ->
                                    onLoginSuccess(session, empresa)
                                }
                                .onFailure { err ->
                                    errorMsg = err.message ?: "Error al iniciar sesión"
                                }
                            loading = false
                        }
                    },
                    enabled = !loading,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF4F46E5))
                ) {
                    if (loading) {
                        CircularProgressIndicator(modifier = Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp))
                        Text("Conectando...", fontWeight = FontWeight.Bold)
                    } else {
                        Text("INGRESAR A INVENTARIO", fontWeight = FontWeight.Black)
                    }
                }
            }
        }
    }
}
