import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from "typeorm";

@Entity("Articulos")
export class Articulo {
    @PrimaryGeneratedColumn()
    Id!: number;

    @Column({ name: "Codigo", length: 50, unique: true })
    Codigo!: string;

    @Column({ name: "Nombre", length: 200 })
    Nombre!: string;

    @Column({ name: "Descripcion", type: "nvarchar", length: "MAX", nullable: true })
    Descripcion?: string;

    @Column({ name: "CategoriaId", type: "int", default: 1 })
    CategoriaId!: number;

    @Column({ name: "CostoCompra", type: "decimal", precision: 18, scale: 4 })
    CostoCompra!: number;

    @Column({ name: "PrecioVenta", type: "decimal", precision: 18, scale: 4 })
    PrecioVenta!: number;

    @Column({ name: "EsExento", type: "bit" }) 
    EsExento!: boolean; 

    @Column({ name: "UtilidadEsperada", type: "decimal", precision: 18, scale: 2 })
    UtilidadEsperada!: number; 

    @CreateDateColumn({ name: "FechaCreacion" })
    FechaCreacion!: Date;

    @Column({ name: "FechaVencimiento", type: "datetime", nullable: true })
    FechaVencimiento!: Date | null;

    @Column({ name: "CostoCompraUSD", type: "decimal", precision: 18, scale: 4, nullable: true })
    CostoCompraUSD?: number | null;

    @Column({ name: "CostoCompraCOP", type: "decimal", precision: 18, scale: 2, nullable: true })
    CostoCompraCOP?: number | null;

    @Column({ name: "CostoCompraVES", type: "decimal", precision: 18, scale: 2, nullable: true })
    CostoCompraVES?: number | null;

    @Column({ name: "PrecioVentaUSD", type: "decimal", precision: 18, scale: 4, nullable: true })
    PrecioVentaUSD?: number | null;

    @Column({ name: "PrecioVentaCOP", type: "decimal", precision: 18, scale: 2, nullable: true })
    PrecioVentaCOP?: number | null;

    @Column({ name: "PrecioVentaVES", type: "decimal", precision: 18, scale: 2, nullable: true })
    PrecioVentaVES?: number | null;

    @Column({ name: "TipoArticulo", type: "varchar", length: 20, default: "REVENTA", nullable: true })
    TipoArticulo?: string;

    @Column({ name: "UnidadMedida", type: "varchar", length: 20, default: "und", nullable: true })
    UnidadMedida?: string;

    @Column({ name: "RendimientoLote", type: "decimal", precision: 18, scale: 4, default: 1, nullable: true })
    RendimientoLote?: number;

    @Column({ name: "StockMinimo", type: "decimal", precision: 18, scale: 4, default: 0, nullable: true })
    StockMinimo?: number;

    @Column({ name: "Activo", type: "bit", default: true })
    Activo!: boolean;

    @Column({ name: "FechaInhabilitacion", type: "datetime", nullable: true })
    FechaInhabilitacion?: Date | null;

    @Column({ name: "MotivoInhabilitacion", type: "nvarchar", length: 250, nullable: true })
    MotivoInhabilitacion?: string | null;

    @Column({ name: "UbicacionId", type: "int", nullable: true })
    UbicacionId?: number | null;
}
