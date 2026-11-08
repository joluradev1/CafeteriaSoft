import React, { useState } from 'react';
import api from '../api';
import { NumericInput } from './NumericInput';

const FormularioCompra = ({ onCompraExitosa }: { onCompraExitosa: () => void }) => {
    const [form, setForm] = useState({
        ProveedorId: 1, // Por ahora fijo hasta tener el CRUD de proveedores
        NumeroFactura: '',
        ArticuloId: '',
        Cantidad: 0,
        CostoUnitario: 0,
        AlmacenId: 1 // Por ahora fijo
    });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await api.post('/compras', form);
            alert("¡Compra registrada y stock actualizado!");
            setForm({ ...form, NumeroFactura: '', ArticuloId: '', Cantidad: 0, CostoUnitario: 0 });
            onCompraExitosa();
        } catch (error) {
            alert("Error al registrar compra");
        }
    };

    return (
        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl shadow-md border border-gray-100 mb-8">
            <h2 className="text-xl font-bold mb-4 text-gray-700">Registrar Entrada de Mercancía</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <input 
                    type="text" placeholder="N° Factura" required
                    className="border p-2 rounded"
                    value={form.NumeroFactura}
                    onChange={e => setForm({...form, NumeroFactura: e.target.value})}
                />
                <NumericInput 
                    placeholder="ID Artículo" required
                    className="border p-2 rounded"
                    value={form.ArticuloId}
                    onChange={e => setForm({...form, ArticuloId: e.target.value})}
                />
                <NumericInput 
                    placeholder="Cantidad" required
                    className="border p-2 rounded"
                    value={form.Cantidad}
                    onChange={e => setForm({...form, Cantidad: Number(e.target.value)})}
                />
                <NumericInput 
                    step="0.01" placeholder="Costo Unitario" required
                    className="border p-2 rounded"
                    value={form.CostoUnitario}
                    onChange={e => setForm({...form, CostoUnitario: Number(e.target.value)})}
                />
            </div>
            <button type="submit" className="mt-4 bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700 transition">
                Guardar Compra
            </button>
        </form>
    );
};

export default FormularioCompra;