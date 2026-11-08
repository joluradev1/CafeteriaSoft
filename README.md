# ☕🍨 Cafeteria Soft

Sistema Integral de Punto de Venta (POS), Inventario por Gramaje/Volumen, Escandallos (Recetas), Producción Interna y Control de Mermas Multimoneda (`USD`, `COP`, `VES`, `BRL`), diseñado especialmente para **Cafeterías, Heladerías, Pastelerías y Confiterías**.

---

## ✨ Módulos Especializados para Cafetería y Heladería

1. **Clasificación de Mercancía (`TipoArticulo`) y Unidades Fraccionarias (`DECIMAL(18,4)`)**:
   - `REVENTA`: Dulces, chocolatinas, galletas empacadas, aguas y refrescos listos para vender (`und`).
   - `INSUMO`: Materia prima comprada a granel como café en grano, leche, azúcar, vasos, barquillas y cubetas de helado (`g`, `kg`, `ml`, `L`, `oz`, `bola`, `vaso`).
   - `PREPARADO`: Bebidas y postres elaborados al momento en barra (Espresso, Cappuccino, Frappe, Copa de Helado, Waffle) que descuentan automáticamente sus insumos por receta al venderse.
   - `PRODUCCION`: Repostería, galletas horneadas o tortas porcionadas elaboradas en cocina mediante órdenes de producción.

2. **Recetas / Escandallos Dinámicos (`/recetas`)**:
   - Definición de ingredientes por producto preparado o lote de producción con porcentaje de merma técnica (`MermaPorcentaje`).
   - Cálculo automático del costo real de la receta en `USD`, `COP` y `VES` y sincronización opcional con el costo del catálogo.
   - Indicador en tiempo real de cuántas porciones/tazas se pueden preparar con el stock actual de insumos.

3. **Órdenes de Producción Interna / Horneado (`/recetas` -> Producción)**:
   - Transformación de materia prima (`INSUMO`) en producto terminado (`PRODUCCION`) en una sola transacción: descuenta los ingredientes de `Stock` e incrementa las unidades terminadas listas para la vitrina.

4. **Control de Mermas, Desperdicios y Degustaciones (`/mermas`)**:
   - Registro tipificado con descuento automático de inventario y valorización al costo histórico:
     - `DERRETIMIENTO_HELADO` (Falla eléctrica / cadena de frío)
     - `VENCIMIENTO` (Caducidad de lácteos o repostería)
     - `PREPARACION_BARISTA` (Calibración de molino / bebida quemada)
     - `DEGUSTACION` (Cucharitas de prueba a clientes / cortesía)
     - `ROTURA_DANO` (Envases o barquillas rotas)
     - `CONSUMO_PERSONAL` (Consumo autorizado de empleados)
   - Integrado directamente en el **Reporte de Rentabilidad (`/rentabilidad`)** para mostrar la **Utilidad Neta Final después de Mermas**.

5. **POS con Modificadores, Sabores y Toppings (`/ventas`)**:
   - Venta de productos preparados al momento con descuento automático de su receta base.
   - Selección de sabores de helado, tipos de leche o toppings adicionales por ítem que descuentan su gramaje/porción directamente del inventario.

---

## 🛠️ Requisitos y Ejecución

1. **Base de Datos (SQL Server)**:
   - Al iniciar el backend (`npm run dev` o `npm start`), `ensure-schema.ts` aplica automáticamente las nuevas columnas y tablas (`ArticuloRecetas`, `MermasInventario`, `OrdenesProduccion`).
   - También puedes ejecutar manualmente el script [`database/migracion_cafeteria_soft.sql`](./database/migracion_cafeteria_soft.sql).

2. **Instalación y Desarrollo**:
   ```bash
   # Instalar dependencias del backend
   npm install

   # Instalar dependencias del frontend
   cd frontend
   npm install

   # Iniciar backend (puerto 4000)
   npm run dev

   # Iniciar frontend (Vite)
   cd frontend
   npm run dev
   ```
