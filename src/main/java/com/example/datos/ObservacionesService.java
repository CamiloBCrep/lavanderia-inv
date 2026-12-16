package com.example.datos;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class ObservacionesService {
  private final JdbcTemplate jdbc;

  public ObservacionesService(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public Integer obtenerOCrear(String texto) {
    if (texto == null) return null;
    var valor = texto.trim();
    if (valor.isEmpty()) return null;
    return jdbc.queryForObject("""
        insert into observaciones (observacion) values (?)
        on conflict (observacion) do update set observacion = excluded.observacion
        returning id
        """, Integer.class, valor);
  }
}
