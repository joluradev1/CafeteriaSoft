package com.ventassoft.inventariomovil

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.*
import com.ventassoft.inventariomovil.data.ApiClient
import com.ventassoft.inventariomovil.data.EmpresaInfo
import com.ventassoft.inventariomovil.data.Ubicacion
import com.ventassoft.inventariomovil.data.UsuarioSession
import com.ventassoft.inventariomovil.ui.CountingScreen
import com.ventassoft.inventariomovil.ui.LoginScreen
import com.ventassoft.inventariomovil.ui.SessionsScreen

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val apiClient = ApiClient(applicationContext)

        setContent {
            MaterialTheme {
                var session by remember { mutableStateOf<UsuarioSession?>(apiClient.getSavedSession()) }
                var empresa by remember { mutableStateOf(EmpresaInfo()) }
                var activeTomaId by remember { mutableStateOf<Int?>(null) }
                var cachedUbicaciones by remember { mutableStateOf<List<Ubicacion>>(emptyList()) }

                LaunchedEffect(session) {
                    if (session != null) {
                        apiClient.getEmpresa().onSuccess { empresa = it }
                    }
                }

                when {
                    session == null -> {
                        LoginScreen(
                            apiClient = apiClient,
                            onLoginSuccess = { s, emp ->
                                session = s
                                empresa = emp
                            }
                        )
                    }
                    activeTomaId != null -> {
                        CountingScreen(
                            apiClient = apiClient,
                            tomaId = activeTomaId!!,
                            esAdmin = session!!.esAdmin,
                            ubicacionesIniciales = cachedUbicaciones,
                            onBack = { activeTomaId = null }
                        )
                    }
                    else -> {
                        SessionsScreen(
                            apiClient = apiClient,
                            session = session!!,
                            empresa = empresa,
                            onOpenSession = { id, ubis ->
                                cachedUbicaciones = ubis
                                activeTomaId = id
                            },
                            onLogout = {
                                apiClient.clearSession()
                                session = null
                                activeTomaId = null
                            }
                        )
                    }
                }
            }
        }
    }
}
