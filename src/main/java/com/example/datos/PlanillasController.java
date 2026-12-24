package com.example.datos;

import java.util.*;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/planillas")
public class PlanillasController {
  private final JdbcTemplate jdbc;
  private final ObservacionesService observaciones;

  public PlanillasController(JdbcTemplate jdbc, ObservacionesService observaciones) {
    this.jdbc = jdbc;
    this.observaciones = observaciones;
  }

  public record ItemPlanilla(Integer idp, Integer unidad) {}
  public record BatchPlanilla(Integer numero, Integer idm, String observaciones, Boolean ticket, List<ItemPlanilla> items) {}

  @PostMapping("/batch")
  @Transactional
  public void crearBatch(@RequestBody BatchPlanilla req) {
    if (req == null || req.numero() == null || req.idm() == null)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Faltan datos de la planilla");
    if (req.items() == null || req.items().isEmpty())
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Agrega al menos un producto");
    var obsid = observaciones.obtenerOCrear(req.observaciones());
    var ticket = req.ticket() != null && req.ticket();
    var registroId = jdbc.queryForObject("select nextval('registro_id_seq')", Integer.class);
    var lote = new ArrayList<Object[]>();
    for (var it : req.items()) {
      if (it == null || it.idp() == null || it.unidad() == null || it.unidad() <= 0)
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Producto o unidad inválidos");
      lote.add(new Object[]{req.numero(), req.idm(), it.idp(), it.unidad(), obsid, ticket, registroId});
    }
    try {
      jdbc.batchUpdate("insert into planillas (numero, idm, idp, unidad, obsid, ticket, registro_id) values (?, ?, ?, ?, ?, ?, ?)", lote);
    } catch (DataIntegrityViolationException e) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "No se pudo crear la planilla: datos inválidos");
    }
  }

  @GetMapping("/detalle")
  public List<Map<String, Object>> detalle(@RequestParam(required = false) Integer numero,
      @RequestParam(required = false) String empresa) {
    var sql = new StringBuilder("""
        select pl.id, pl.registro_id, pl.fecha, pl.numero, pl.ticket, pl.obsid,
               coalesce(o.observacion, '') as observaciones,
               m.nombre as minero, m.empresa, p.producto, pl.unidad,
               (pl.unidad * pl.precio_unitario) as total
        from planillas pl
        join mineros m on m.id = pl.idm
        join productos p on p.id = pl.idp
        left join observaciones o on o.id = pl.obsid
        where 1=1
        """);
    var params = new ArrayList<Object>();
    agregarFiltros(sql, params, numero);
    if (empresa != null && !empresa.isEmpty()) { sql.append(" and m.empresa = ?"); params.add(empresa); }
    sql.append(" order by p.producto, m.nombre");
    return jdbc.queryForList(sql.toString(), params.toArray());
  }

  @GetMapping("/filtros")
  public Map<String, Object> filtros(@RequestParam(required = false) String empresa,
      @RequestParam(required = false) Integer numero) {
    var siguienteNumero = jdbc.queryForObject("select coalesce(max(numero), 0) + 1 from planillas", Integer.class);
    if (numero != null) {
      var empresas = jdbc.queryForList("""
          select distinct m.empresa from planillas pl
          join mineros m on m.id = pl.idm
          where pl.numero = ? order by m.empresa
          """, String.class, numero);
      var empresaFiltro = empresas.size() == 1 ? empresas.get(0) : empresa;
      List<Integer> numeros;
      if (empresaFiltro != null && !empresaFiltro.isEmpty()) {
        numeros = jdbc.queryForList("""
            select distinct pl.numero from planillas pl
            join mineros m on m.id = pl.idm
            where m.empresa = ? order by pl.numero
            """, Integer.class, empresaFiltro);
      } else {
        numeros = jdbc.queryForList("select distinct numero from planillas order by numero", Integer.class);
      }
      return Map.of("empresas", empresas, "numeros", numeros, "siguienteNumero", siguienteNumero);
    }

    var empresas = jdbc.queryForList("select distinct empresa from mineros order by empresa", String.class);
    List<Integer> numeros;
    if (empresa != null && !empresa.isEmpty()) {
      numeros = jdbc.queryForList("""
          select distinct pl.numero from planillas pl
          join mineros m on m.id = pl.idm
          where m.empresa = ? order by pl.numero
          """, Integer.class, empresa);
    } else {
      numeros = jdbc.queryForList("select distinct numero from planillas order by numero", Integer.class);
    }
    return Map.of("empresas", empresas, "numeros", numeros, "siguienteNumero", siguienteNumero);
  }

  @GetMapping("/totales")
  public Map<String, Object> totales(@RequestParam(required = false) Integer numero,
      @RequestParam(required = false) String empresa) {
    var where = new StringBuilder(" where 1=1");
    var params = new ArrayList<Object>();
    agregarFiltros(where, params, numero);
    var joinEmpresa = "";
    if (empresa != null && !empresa.isEmpty()) {
      joinEmpresa = " join mineros m on m.id = pl.idm";
      where.append(" and m.empresa = ?");
      params.add(empresa);
    }

    var items = jdbc.queryForList("""
        select p.producto, sum(pl.unidad) as cantidad,
               sum(pl.unidad * pl.precio_unitario) as total
        from planillas pl
        join productos p on p.id = pl.idp
        """ + joinEmpresa + where + " group by p.producto order by p.producto", params.toArray());

    var totalGeneral = jdbc.queryForObject(
        "select coalesce(sum(pl.unidad * pl.precio_unitario), 0) from planillas pl" + joinEmpresa + where,
        Long.class, params.toArray());

    return Map.of("items", items, "totalGeneral", totalGeneral);
  }

  private void agregarFiltros(StringBuilder sql, List<Object> params, Integer numero) {
    if (numero != null) { sql.append(" and pl.numero = ?"); params.add(numero); }
  }
}
