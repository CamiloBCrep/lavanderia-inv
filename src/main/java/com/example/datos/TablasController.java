package com.example.datos;

import java.util.*;
import org.springframework.core.env.Environment;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

// Solo accede a las tablas y columnas declaradas en application.properties
@RestController
@RequestMapping("/api/tablas")
public class TablasController {
  private final JdbcTemplate jdbc;
  private final Environment env;
  private final ObservacionesService observaciones;

  public TablasController(JdbcTemplate jdbc, Environment env, ObservacionesService observaciones) {
    this.jdbc = jdbc;
    this.env = env;
    this.observaciones = observaciones;
  }

  private List<String> editables(String tabla) {
    var columnas = env.getProperty("app.tablas." + tabla);
    if (columnas == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Tabla no permitida");
    if (columnas.isBlank()) return List.of();
    return List.of(columnas.split("\\s*,\\s*"));
  }

  private List<String> claves(String tabla) {
    editables(tabla);
    var claves = env.getProperty("app.tablas." + tabla + ".key", "id");
    return List.of(claves.split("\\s*,\\s*"));
  }

  private List<String> insertables(String tabla) {
    var columnas = env.getProperty("app.tablas." + tabla + ".insert");
    if (columnas == null) {
      var todas = new ArrayList<String>(claves(tabla));
      for (var c : editables(tabla)) if (!todas.contains(c)) todas.add(c);
      return todas;
    }
    return List.of(columnas.split("\\s*,\\s*"));
  }

  @GetMapping("/{tabla}")
  public Map<String, Object> listar(@PathVariable String tabla,
      @RequestParam(defaultValue = "") String q,
      @RequestParam(defaultValue = "1") int page,
      @RequestParam(defaultValue = "10") int size,
      @RequestParam(defaultValue = "") String orden,
      @RequestParam(defaultValue = "asc") String dir,
      @RequestParam Map<String, String> all) {
    var columnas = editables(tabla);
    var key = claves(tabla);
    var insert = insertables(tabla);
    var where = new StringBuilder(" where 1=1");
    var params = new ArrayList<Object>();

    var filtros = new LinkedHashMap<String, String>();
    for (var e : all.entrySet()) {
      if (e.getKey().startsWith("f_") && e.getValue() != null && !e.getValue().isBlank()) {
        filtros.put(e.getKey().substring(2), e.getValue());
      }
    }

    if (q != null && !q.isBlank()) {
      var cols = columnasBusqueda(tabla);
      if (!cols.isEmpty()) {
        where.append(" and (");
        for (int i = 0; i < cols.size(); i++) {
          if (i > 0) where.append(" or ");
          where.append("cast(").append(cols.get(i)).append(" as text) ilike ?");
          params.add("%" + q.trim() + "%");
        }
        where.append(")");
      }
    }
    for (var e : filtros.entrySet()) {
      if ("planillas".equals(tabla) && "fecha_desde".equals(e.getKey())) {
        where.append(" and pl.fecha::date >= ?::date"); params.add(e.getValue()); continue;
      }
      if ("planillas".equals(tabla) && "fecha_hasta".equals(e.getKey())) {
        where.append(" and pl.fecha::date <= ?::date"); params.add(e.getValue()); continue;
      }
      var col = columnaFiltro(tabla, e.getKey());
      if (col != null) { where.append(" and cast(").append(col).append(" as text) = ?"); params.add(e.getValue()); }
    }

    var base = fromSql(tabla) + where;
    var total = jdbc.queryForObject("select count(*) from " + base, Integer.class, params.toArray());
    var offset = Math.max(0, (page - 1) * size);
    var paramsFila = new ArrayList<>(params);
    paramsFila.add(size);
    paramsFila.add(offset);
    var ordenFinal = ordenSql(tabla, key);
    if (orden != null && !orden.isBlank()) {
      var col = columnaFiltro(tabla, orden.trim());
      if (col != null) {
        var sentido = "desc".equalsIgnoreCase(dir) ? "desc" : "asc";
        ordenFinal = col + " " + sentido + " nulls last, " + ordenFinal;
      }
    }
    var filas = jdbc.queryForList(selectSql(tabla) + where + " order by " + ordenFinal + " limit ? offset ?",
        paramsFila.toArray());

    var opcionesFiltro = new LinkedHashMap<String, List<String>>();
    for (var col : columnasMostradas(tabla)) {
      var real = columnaFiltro(tabla, col);
      if (real == null) continue;
      opcionesFiltro.put(col, jdbc.queryForList("select distinct cast(" + real + " as text) as v from " + fromSql(tabla) + " where " + real + " is not null order by v desc limit 100", String.class));
    }

    return Map.of("editables", columnas, "key", key, "insertables", insert, "filas", filas,
        "opciones", opciones(tabla), "total", total, "page", page, "size", size, "opcionesFiltro", opcionesFiltro);
  }

  @GetMapping("/{tabla}/todos")
  public List<Map<String, Object>> todos(@PathVariable String tabla) {
    editables(tabla);
    return jdbc.queryForList(selectSql(tabla) + " order by " + ordenSql(tabla, claves(tabla)));
  }

  @PutMapping("/{tabla}/{id}")
  public void actualizar(@PathVariable String tabla, @PathVariable String id,
      @RequestBody Map<String, String> cambios) {
    var permitidas = editables(tabla);
    var key = claves(tabla);
    var valoresKey = id.split("\\|", -1);
    if (valoresKey.length != key.size())
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Llave inválida");
    cambios.forEach((columna, valor) -> {
      if ("planillas".equals(tabla) && "observaciones".equals(columna)) {
        var params = new ArrayList<Object>();
        params.add(observaciones.obtenerOCrear(valor));
        params.addAll(Arrays.asList(valoresKey));
        jdbc.update("update planillas set obsid = ? where " + whereKey(key), params.toArray());
        return;
      }
      if (!permitidas.contains(columna))
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Columna no editable");
      var sql = "update " + tabla + " set " + columna + " = ? where " + whereKey(key);
      var params = new ArrayList<Object>();
      if ("ticket".equals(columna)) {
        params.add(Boolean.parseBoolean(valor));
      } else {
        params.add(valor == null || valor.isEmpty() ? null : valor);
      }
      params.addAll(Arrays.asList(valoresKey));
      jdbc.update(sql, params.toArray());
    });
  }

  @PostMapping("/{tabla}")
  public void crear(@PathVariable String tabla, @RequestBody Map<String, String> datos) {
    var permitidas = insertables(tabla);
    var columnas = new ArrayList<String>();
    var valores = new ArrayList<Object>();
    datos.forEach((columna, valor) -> {
      if ("planillas".equals(tabla) && "observaciones".equals(columna)) {
        var obsid = observaciones.obtenerOCrear(valor);
        if (obsid != null) {
          columnas.add("obsid");
          valores.add(obsid);
        }
        return;
      }
      if (!permitidas.contains(columna))
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Columna no permitida");
      if (valor != null && !valor.isEmpty()) {
        columnas.add(columna);
        valores.add("ticket".equals(columna) ? Boolean.parseBoolean(valor) : valor);
      }
    });
    if (columnas.isEmpty())
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Sin datos para crear");
    var marks = String.join(", ", columnas.stream().map(c -> "?").toList());
    var sql = "insert into " + tabla + " (" + String.join(", ", columnas) + ") values (" + marks + ")";
    try {
      jdbc.update(sql, valores.toArray());
    } catch (DataIntegrityViolationException e) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "No se pudo crear: clave duplicada o referencia inválida");
    }
  }

  @DeleteMapping("/{tabla}/{id}")
  public void eliminar(@PathVariable String tabla, @PathVariable String id) {
    if (!"planillas".equals(tabla))
      throw new ResponseStatusException(HttpStatus.METHOD_NOT_ALLOWED, "Eliminación no permitida");
    var key = claves(tabla);
    var valoresKey = id.split("\\|", -1);
    if (valoresKey.length != key.size())
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Llave inválida");
    var sql = "delete from " + tabla + " where " + whereKey(key);
    jdbc.update(sql, Arrays.asList(valoresKey).toArray());
  }

  private Map<String, List<Map<String, Object>>> opciones(String tabla) {
    var res = new HashMap<String, List<Map<String, Object>>>();
    for (var col : insertables(tabla)) {
      var conf = env.getProperty("app.tablas." + tabla + ".fk." + col);
      if (conf == null) continue;
      var partes = conf.split("\\s*:\\s*");
      if (partes.length != 3) continue;
      var refTabla = partes[0];
      var refId = partes[1];
      var refLabel = partes[2];
      var filas = jdbc.queryForList("select " + refId + " as value, " + refLabel + " as label from " + refTabla + " order by " + refLabel);
      res.put(col, filas);
    }
    if ("mineros".equals(tabla)) {
      var empresas = jdbc.queryForList("select distinct empresa as value, empresa as label from mineros where empresa is not null and empresa <> '' order by empresa");
      res.put("empresa", empresas);
    }
    return res;
  }

  private String selectSql(String tabla) {
    if ("planillas".equals(tabla)) {
      return """
          select pl.id, to_char(pl.fecha, 'YYYY-MM-DD HH24:MI') as fecha, pl.numero as ficha, m.empresa as empresa, m.nombre as minero, p.producto, pl.unidad, pl.ticket, pl.obsid, coalesce(o.observacion, '') as observaciones
          from planillas pl
          join mineros m on m.id = pl.idm
          join productos p on p.id = pl.idp
          left join observaciones o on o.id = pl.obsid
          """;
    }
    return "select * from " + tabla;
  }

  private String fromSql(String tabla) {
    if ("planillas".equals(tabla)) {
      return "planillas pl join mineros m on m.id = pl.idm join productos p on p.id = pl.idp left join observaciones o on o.id = pl.obsid";
    }
    return tabla;
  }

  private List<String> columnasMostradas(String tabla) {
    if ("planillas".equals(tabla)) return List.of("fecha", "ficha", "empresa", "minero", "producto", "unidad");
    if ("mineros".equals(tabla)) return List.of("id", "nombre", "empresa");
    if ("productos".equals(tabla)) return List.of("id", "producto", "precio");
    return List.of();
  }

  private String columnaFiltro(String tabla, String col) {
    if ("planillas".equals(tabla)) {
      return switch (col) {
        case "fecha" -> "pl.fecha";
        case "ficha" -> "pl.numero";
        case "empresa" -> "m.empresa";
        case "minero" -> "m.nombre";
        case "producto" -> "p.producto";
        default -> null;
      };
    }
    if ("mineros".equals(tabla)) return switch (col) {
      case "nombre" -> "nombre";
      case "empresa" -> "empresa";
      default -> null;
    };
    if ("productos".equals(tabla)) return switch (col) {
      case "producto" -> "producto";
      case "precio" -> "precio";
      default -> null;
    };
    return null;
  }

  private List<String> columnasBusqueda(String tabla) {
    if ("planillas".equals(tabla)) return List.of("m.nombre", "m.empresa", "p.producto", "cast(pl.numero as text)", "to_char(pl.fecha, 'YYYY-MM-DD')", "to_char(pl.fecha, 'DD-MM-YYYY')", "o.observacion");
    if ("mineros".equals(tabla)) return List.of("nombre", "empresa");
    if ("productos".equals(tabla)) return List.of("producto");
    return List.of();
  }

  private String ordenSql(String tabla, List<String> key) {
    var prefijo = "planillas".equals(tabla) ? "pl." : "";
    return String.join(", ", key.stream().map(c -> prefijo + c).toList());
  }

  private String whereKey(List<String> key) {
    return String.join(" and ", key.stream().map(c -> c + " = ?").toList());
  }
}
