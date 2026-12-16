package com.example.datos;

import java.io.*;
import java.time.LocalDate;
import java.util.*;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/excel")
public class ExcelController {

  public record Hoja(List<String> encabezados, List<List<String>> filas) {}
  public record Cambio(int fila, int columna, String valor) {}

  // Lee la primera hoja; la fila 1 son los encabezados
  @PostMapping("/leer")
  public Hoja leer(@RequestParam("archivo") MultipartFile archivo) throws IOException {
    try (var wb = new XSSFWorkbook(archivo.getInputStream())) {
      var hoja = wb.getSheetAt(0);
      var formato = new DataFormatter();
      var evaluador = wb.getCreationHelper().createFormulaEvaluator();
      var cabecera = hoja.getRow(0);
      if (cabecera == null) throw error("La fila 1 debe tener los encabezados");
      int columnas = cabecera.getLastCellNum();
      var filas = new ArrayList<List<String>>();
      for (int f = 0; f <= hoja.getLastRowNum(); f++) {
        var fila = hoja.getRow(f);
        var valores = new ArrayList<String>();
        for (int c = 0; c < columnas; c++) {
          var celda = fila == null ? null : fila.getCell(c);
          String texto = "";
          if (celda != null) {
            try { texto = formato.formatCellValue(celda, evaluador); }
            catch (RuntimeException e) { texto = formato.formatCellValue(celda); }
          }
          valores.add(texto);
        }
        filas.add(valores);
      }
      var encabezados = filas.remove(0);
      return new Hoja(encabezados, filas);
    }
  }

  // Modifica solo las celdas recibidas; el resto del libro se mantiene
  @PostMapping("/guardar")
  public ResponseEntity<byte[]> guardar(@RequestParam("archivo") MultipartFile archivo,
      @RequestPart("cambios") List<Cambio> cambios) throws IOException {
    try (var wb = new XSSFWorkbook(archivo.getInputStream());
         var salida = new ByteArrayOutputStream()) {
      var hoja = wb.getSheetAt(0);
      for (var cambio : cambios) {
        int f = cambio.fila() + 1; // se salta el encabezado
        var fila = hoja.getRow(f) != null ? hoja.getRow(f) : hoja.createRow(f);
        var celda = fila.getCell(cambio.columna(), Row.MissingCellPolicy.CREATE_NULL_AS_BLANK);
        escribir(celda, cambio.valor().trim());
      }
      wb.setForceFormulaRecalculation(true);
      wb.write(salida);
      return ResponseEntity.ok()
          .contentType(MediaType.APPLICATION_OCTET_STREAM)
          .body(salida.toByteArray());
    }
  }

  private void escribir(Cell celda, String valor) {
    if (celda.getCellType() == CellType.FORMULA) throw error("No se pueden sobrescribir fórmulas");
    if (valor.isEmpty()) { celda.setBlank(); return; }
    boolean esNumero = valor.matches("-?\\d+([.,]\\d+)?");
    if (celda.getCellType() == CellType.NUMERIC) {
      if (DateUtil.isCellDateFormatted(celda)) {
        try { celda.setCellValue(LocalDate.parse(valor)); }
        catch (RuntimeException e) { throw error("Escribe la fecha como AAAA-MM-DD"); }
      } else if (esNumero) {
        celda.setCellValue(Double.parseDouble(valor.replace(',', '.')));
      } else {
        throw error("Se esperaba un número: " + valor);
      }
    } else if (celda.getCellType() == CellType.BLANK && esNumero && !valor.matches("-?0\\d.*")) {
      celda.setCellValue(Double.parseDouble(valor.replace(',', '.')));
    } else {
      celda.setCellValue(valor);
    }
  }

  private ResponseStatusException error(String mensaje) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, mensaje);
  }
}
