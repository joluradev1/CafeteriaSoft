import { Entity, PrimaryGeneratedColumn, Column } from "typeorm";

@Entity("Permisos")
export class Permiso {
    @PrimaryGeneratedColumn()
    Id!: number;

    @Column({ name: "Codigo", length: 64, unique: true })
    Codigo!: string;

    @Column({ name: "Descripcion", type: "nvarchar", length: 200, nullable: true })
    Descripcion?: string | null;
}

