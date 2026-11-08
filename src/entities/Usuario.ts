import { Entity, PrimaryGeneratedColumn, Column } from "typeorm";

@Entity("Usuarios")
export class Usuario {
    @PrimaryGeneratedColumn()
    Id!: number;

    @Column({ name: "Usuario", length: 50, unique: true })
    Usuario!: string;

    @Column({ name: "PasswordHash", length: 255 })
    PasswordHash!: string;

    @Column({ name: "Activo", type: "bit" })
    Activo!: boolean;
}

