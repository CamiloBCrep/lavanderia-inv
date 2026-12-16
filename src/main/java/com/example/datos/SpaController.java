package com.example.datos;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class SpaController {
  @GetMapping({"/detalle", "/totales", "/excel", "/tablas"})
  public String spa() {
    return "forward:/index.html";
  }
}
