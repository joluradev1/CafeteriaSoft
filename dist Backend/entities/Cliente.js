"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Cliente = void 0;
const typeorm_1 = require("typeorm");
let Cliente = class Cliente {
};
exports.Cliente = Cliente;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], Cliente.prototype, "Id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: "Cedula_Rif", length: 50, unique: true }),
    __metadata("design:type", String)
], Cliente.prototype, "Cedula", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: "Nombre", length: 200 }),
    __metadata("design:type", String)
], Cliente.prototype, "Nombre", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: "Direccion", type: "nvarchar", length: "MAX", nullable: true }),
    __metadata("design:type", String)
], Cliente.prototype, "Direccion", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: "Telefono", length: 50, nullable: true }),
    __metadata("design:type", String)
], Cliente.prototype, "Telefono", void 0);
exports.Cliente = Cliente = __decorate([
    (0, typeorm_1.Entity)("Clientes") // Asegúrate de que este nombre coincida con tu tabla en SQL Server
], Cliente);
