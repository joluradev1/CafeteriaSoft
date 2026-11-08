import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, OneToMany } from "typeorm";

@Entity("Clientes") // Asegúrate de que este nombre coincida con tu tabla en SQL Server
export class Cliente {
    @PrimaryGeneratedColumn()
    Id!: number;

    @Column({ name: "Cedula_Rif", length: 50, unique: true })
    Cedula!: string;

    @Column({ name: "Nombre", length: 200 })
    Nombre!: string;    

    @Column({ name: "Direccion", type: "nvarchar", length: "MAX", nullable: true })
    Direccion!: string;

    @Column({ name: "Telefono", length: 50, nullable: true })
    Telefono!: string;    

    //@Column({ name: "Email", length: 100, nullable: true })
    //Email: string;

    //@CreateDateColumn({ name: "FechaRegistro" })
    //FechaRegistro: Date;
}