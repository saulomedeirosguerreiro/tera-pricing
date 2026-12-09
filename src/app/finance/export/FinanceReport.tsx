import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import {
  dateBR,
  type ExportDoc,
  type ExportSection,
  type ExportValue,
} from '../../../lib/finance/export'
import { money } from '../../../lib/format'

/**
 * Relatório do financeiro em PDF (A4 deitado): cabeçalho com empresa/período/filtros, resumo e
 * as tabelas. O cabeçalho da tabela repete em cada página; o rodapé numera as páginas.
 */
const styles = StyleSheet.create({
  page: {
    paddingTop: 32,
    paddingBottom: 44,
    paddingHorizontal: 32,
    fontFamily: 'Helvetica',
    fontSize: 8.5,
    color: '#10172E',
  },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 15, marginBottom: 4 },
  meta: { fontSize: 8.5, color: '#5B6478', marginBottom: 1 },
  summary: { flexDirection: 'row', gap: 8, marginTop: 10, marginBottom: 4 },
  summaryCell: {
    flexGrow: 1,
    flexBasis: 0,
    borderWidth: 1,
    borderColor: '#E3E7EF',
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  summaryLabel: { fontSize: 8, color: '#5B6478' },
  summaryValue: { fontFamily: 'Helvetica-Bold', fontSize: 12, marginTop: 2 },
  heading: { fontFamily: 'Helvetica-Bold', fontSize: 10.5, marginTop: 14, marginBottom: 4 },
  table: { marginTop: 6 },
  row: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: '#E3E7EF' },
  head: { backgroundColor: '#F3F5F9', borderBottomWidth: 1, borderBottomColor: '#CBD2DE' },
  totals: { borderTopWidth: 1, borderTopColor: '#10172E', borderBottomWidth: 0 },
  cell: { paddingVertical: 4, paddingHorizontal: 4 },
  headText: { fontFamily: 'Helvetica-Bold', fontSize: 8, color: '#3A4256' },
  bold: { fontFamily: 'Helvetica-Bold' },
  right: { textAlign: 'right' },
  empty: { paddingVertical: 10, color: '#5B6478' },
  footer: {
    position: 'absolute',
    bottom: 20,
    left: 32,
    right: 32,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7.5,
    color: '#8A93A5',
  },
})

function text(value: ExportValue | undefined, kind: string): string {
  if (value == null || value === '') return ''
  if (kind === 'money' && typeof value === 'number') return money(value)
  if (kind === 'date') return dateBR(String(value))
  return String(value)
}

function Table({ section }: { section: ExportSection }) {
  const total = section.columns.reduce((sum, column) => sum + column.width, 0)
  const width = (w: number) => `${(w / total) * 100}%`
  return (
    <View style={styles.table}>
      <View style={[styles.row, styles.head]} fixed>
        {section.columns.map((column) => (
          <Text
            key={column.key}
            style={[
              styles.cell,
              styles.headText,
              { width: width(column.width) },
              column.kind === 'money' ? styles.right : {},
            ]}
          >
            {column.label}
          </Text>
        ))}
      </View>
      {section.rows.length === 0 ? <Text style={styles.empty}>Nenhum registro.</Text> : null}
      {section.rows.map((row, index) => (
        <View key={index} style={styles.row} wrap={false}>
          {section.columns.map((column) => (
            <Text
              key={column.key}
              style={[
                styles.cell,
                { width: width(column.width) },
                column.kind === 'money' ? styles.right : {},
              ]}
            >
              {text(row[column.key], column.kind)}
            </Text>
          ))}
        </View>
      ))}
      {section.totals ? (
        <View style={[styles.row, styles.totals]} wrap={false}>
          {section.columns.map((column, index) => (
            <Text
              key={column.key}
              style={[
                styles.cell,
                styles.bold,
                { width: width(column.width) },
                column.kind === 'money' ? styles.right : {},
              ]}
            >
              {/* O rótulo "Total" vai na primeira coluna, qualquer que seja o tipo dela. */}
              {text(section.totals?.[column.key], index === 0 ? 'text' : column.kind)}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  )
}

export function FinanceReport({ doc }: { doc: ExportDoc }) {
  return (
    <Document title={doc.title}>
      <Page size="A4" orientation="landscape" style={styles.page}>
        <Text style={styles.title}>{doc.title}</Text>
        {doc.meta.map((line) => (
          <Text key={line} style={styles.meta}>
            {line}
          </Text>
        ))}
        {doc.summary.length > 0 ? (
          <View style={styles.summary}>
            {doc.summary.map((item) => (
              <View key={item.label} style={styles.summaryCell}>
                <Text style={styles.summaryLabel}>{item.label}</Text>
                <Text style={styles.summaryValue}>{money(item.value)}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {doc.sections.map((section, index) => (
          <View key={index}>
            {section.heading ? <Text style={styles.heading}>{section.heading}</Text> : null}
            <Table section={section} />
          </View>
        ))}
        <View style={styles.footer} fixed>
          <Text>{doc.meta[0]}</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  )
}
