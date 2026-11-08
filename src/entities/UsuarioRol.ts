import { Entity, PrimaryColumn } from "typeorm";

@Entity("UsuariosRoles")
export class UsuarioRol {
    @PrimaryColumn({ name: "UsuarioId", type: "int" })
    UsuarioId!: number;

    @PrimaryColumn({ name: "RolId", type: "int" })
    RolId!: number;
}

