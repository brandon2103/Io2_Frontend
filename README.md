# Sistema de Inventario de Artículos de Limpieza

Este proyecto es un sistema de inventario para artículos de limpieza que permite realizar un seguimiento de las cantidades disponibles, fechas de vencimiento y otros datos relevantes.

## Estructura del Frontend

El frontend está desarrollado en React y consta de las siguientes secciones:

1. **Inventario Actual**: Muestra la cantidad actual de cada producto de limpieza.
2. **Histórico de Inventario**: Gráficos históricos de la evolución del inventario.
3. **Alertas**: Muestra alertas de productos próximos a vencer.
4. **Estadísticas**: Proporciona estadísticas sobre el inventario.
5. **Consulta de Datos**: Permite realizar búsquedas en el historial de movimientos.

## Instrucciones para el Backend

El backend debe ser implementado para proporcionar los siguientes endpoints:

### 1. Obtener Inventario Actual

```
GET /api/inventario
```

Respuesta esperada:
```json
{
  "inventario": {
    "Escobas": { "cantidad": 25 },
    "Trapeadores": { "cantidad": 15 },
    "Desinfectantes": { "cantidad": 30 },
    "Trapos": { "cantidad": 50 },
    "Cloro": { "cantidad": 20 },
    "Bolsas de basura": { "cantidad": 100 }
  },
  "proximosVencer": [
    {
      "nombre": "Desinfectantes",
      "cantidad": 5,
      "fechaVencimiento": "2023-12-15"
    }
  ]
}
```

### 2. Obtener Histórico de Inventario por Producto

```
GET /api/inventario/historico/:producto
```

Respuesta esperada:
```json
{
  "historico": [
    {
      "fecha": "2023-01-15",
      "producto": "Desinfectantes",
      "cantidad": 5,
      "movimiento": "Entrada",
      "fechaVencimiento": "2023-12-15",
      "estado": "Próximo a vencer"
    },
    {
      "fecha": "2023-01-10",
      "producto": "Desinfectantes",
      "cantidad": 2,
      "movimiento": "Salida",
      "fechaVencimiento": null,
      "estado": "Normal"
    }
  ]
}
```

### 3. Obtener Estadísticas por Producto

```
GET /api/inventario/estadisticas/:producto
```

Respuesta esperada:
```json
{
  "estadisticas": {
    "media": 25.5,
    "mediana": 25,
    "moda": 30,
    "minimo": 10,
    "maximo": 40,
    "desviacionEstandar": 5.2,
    "varianza": 27.04
  }
}
```

## Instrucciones de implementación

1. El backend debe conectarse a un archivo Excel que contenga la información del inventario.
2. Debe verificar fechas de vencimiento y generar alertas para productos próximos a vencer.
3. Debe calcular estadísticas basadas en el histórico de inventario.
4. El formato del archivo Excel debe contener al menos las siguientes columnas:
   - Producto
   - Cantidad
   - Fecha de movimiento
   - Tipo de movimiento (Entrada/Salida)
   - Fecha de vencimiento (para productos que aplique)

## Alertas de vencimiento

El sistema debe verificar diariamente los productos próximos a vencer (30 días antes de la fecha) y actualizar la propiedad `proximosVencer` en la respuesta del endpoint `/api/inventario`. Esto generará alertas visuales en el dashboard para notificar al usuario.