import { Entity, PrimaryGeneratedColumn, Column } from "typeorm";

@Entity("Roles")
export class Rol {
    @PrimaryGeneratedColumn()
    Id!: number;

    @Column({ name: "Nombre", length: 50, unique: true })
    Nombre!: string;

    @Column({ name: "Activo", type: "bit" })
    Activo!: boolean;
}

