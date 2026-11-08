import React, { useEffect, useState } from 'react';
import api from '../api';
import { TrendingUp, DollarSign, PieChart } from 'lucide-react';
import { useCurrency } from '../context/CurrencyContext';

export const ReportesPage = () => {
    const { formatPrecio, monedaDefecto } = useCurrency();
    const [datos, setDatos] = useState<any[]>([]);

    useEffect(() => {
        api.get('/reportes/utilidad').then(res => setDatos(res.data));
    }, []);

    const totalVentas = datos.reduce((acc, curr) => acc + curr.TotalVenta, 0);
    const totalUtilidad = datos.reduce((acc, curr) => acc + curr.UtilidadBruta, 0);

    return (
        <div className="p-6">
            <h1 className="text-2xl font-bold mb-6 flex items-center gap-2"><PieChart className="text-purple-600"/> Análisis de Rentabilidad</h1>
            
            {/* Indicadores Rápidos */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <div className="bg-white p-6 rounded-xl shadow-sm border-l-4 border-blue-500">
                    <p className="text-gray-500 text-sm font-medium">Ventas Totales ({monedaDefecto})</p>
                    <p className="text-3xl font-bold text-gray-800">{formatPrecio(totalVentas)}</p>
                </div>
                <div className="bg-white p-6 rounded-xl shadow-sm border-l-4 border-green-500">
                    <p className="text-gray-500 text-sm font-medium">Utilidad Bruta (Ganancia Real en {monedaDefecto})</p>
                    <p className="text-3xl font-bold text-green-600">{formatPrecio(totalUtilidad)}</p>
                </div>
            </div>

            {/* Tabla Detallada */}
            <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
                <table className="w-full text-left">
                    <thead className="bg-gray-50">
                        <tr>
                            <th className="p-4">Fecha</th>
                            <th className="p-4">Producto</th>
                            <th className="p-4 text-right">Venta</th>
                            <th className="p-4 text-right">Costo</th>
                            <th className="p-4 text-right text-green-600">Utilidad ({monedaDefecto})</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {datos.map((d, i) => (
                            <tr key={i} className="hover:bg-gray-50 text-sm">
                                <td className="p-4">{new Date(d.Fecha).toLocaleDateString()}</td>
                                <td className="p-4 font-medium">{d.Articulo}</td>
                                <td className="p-4 text-right">{formatPrecio(d.TotalVenta)}</td>
                                <td className="p-4 text-right text-gray-400">{formatPrecio(d.TotalCosto)}</td>
                                <td className="p-4 text-right font-bold text-green-600">{formatPrecio(d.UtilidadBruta)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};