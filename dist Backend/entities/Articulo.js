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
exports.Articulo = void 0;
const typeorm_1 = require("typeorm");
let Articulo = class Articulo {
};
exports.Articulo = Articulo;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], Articulo.prototype, "Id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: "Codigo", length: 50, unique: true }),
    __metadata("design:type", String)
], Articulo.prototype, "Codigo", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: "Nombre", length: 200 }),
    __metadata("design:type", String)
], Articulo.prototype, "Nombre", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: "Descripcion", type: "nvarchar", length: "MAX", nullable: true }),
    __metadata("design:type", String)
], Articulo.prototype, "Descripcion", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: "CostoCompra", type: "decimal", precision: 18, scale: 2 }),
    __metadata("design:type", Number)
], Articulo.prototype, "CostoCompra", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: "PrecioVenta", type: "decimal", precision: 18, scale: 2 }),
    __metadata("design:type", Number)
], Articulo.prototype, "PrecioVenta", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: "EsExento", type: "bit" }) // Quitamos el default de aquí para que TypeORM mande el valor
    ,
    __metadata("design:type", Boolean)
], Articulo.prototype, "EsExento", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: "FechaCreacion" }),
    __metadata("design:type", Date)
], Articulo.prototype, "FechaCreacion", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: "FechaVencimiento", type: "datetime", nullable: true }),
    __metadata("design:type", Object)
], Articulo.prototype, "FechaVencimiento", void 0);
exports.Articulo = Articulo = __decorate([
    (0, typeorm_1.Entity)("Articulos")
], Articulo);
