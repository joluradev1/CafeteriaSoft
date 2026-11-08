import { Entity, PrimaryGeneratedColumn, Column } from "typeorm";

@Entity("Categorias")
export class Categoria {
    @PrimaryGeneratedColumn()
    Id!: number;

    @Column({ name: "Codigo", length: 50, nullable: true })
    Codigo?: string;

    @Column({ name: "Nombre", length: 150 })
    Nombre!: string;

    @Column({ name: "PorcentajeUtilidad", type: "decimal", precision: 5, scale: 2, default: 30.00 })
    PorcentajeUtilidad!: number;

    @Column({ name: "Activo", type: "bit", default: true })
    Activo!: boolean;
}
