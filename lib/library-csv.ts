// Reads an uploaded library export. Works out from the column names whether
// it came from Goodreads or StoryGraph, then maps each row to a Book.

import Papa from 'papaparse';
import type { Book } from './types';
import { mapGoodreadsRow, type GoodreadsRow } from './csv-parser';
import { mapStoryGraphRow, type StoryGraphRow } from './storygraph';

export type CsvSource = 'goodreads' | 'storygraph';

export interface ParseResult {
  success: boolean;
  /** Null when the file is not an export the app knows. */
  source: CsvSource | null;
  books: Book[];
  totalRows: number;
  processedRows: number;
  skippedRows: number;
  errors: string[];
}

type Row = Record<string, string>;

/** Which site an export came from, judged by columns only that site has. */
export function detectSource(columns: string[]): CsvSource | null {
  const has = (...names: string[]) => names.every(name => columns.includes(name));
  if (has('Title', 'Author', 'Exclusive Shelf')) return 'goodreads';
  if (has('Title', 'Authors', 'Read Status')) return 'storygraph';
  return null;
}

function toResult(parsed: Papa.ParseResult<Row>): ParseResult {
  const source = detectSource(parsed.meta.fields ?? []);
  const result: ParseResult = {
    success: false,
    source,
    books: [],
    totalRows: parsed.data.length,
    processedRows: 0,
    skippedRows: 0,
    errors: [],
  };
  if (!source) {
    result.skippedRows = result.totalRows;
    result.errors.push('This does not look like a Goodreads or StoryGraph export. Upload the CSV just as you downloaded it.');
    return result;
  }

  parsed.data.forEach((row, i) => {
    try {
      const book = source === 'storygraph'
        ? mapStoryGraphRow(row as unknown as StoryGraphRow)
        : mapGoodreadsRow(row as unknown as GoodreadsRow);
      if (book) {
        result.books.push(book);
        result.processedRows++;
      } else {
        result.skippedRows++;
      }
    } catch (error) {
      result.errors.push(`Row ${i + 1}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      result.skippedRows++;
    }
  });

  result.success = result.books.length > 0;
  if (!result.success && result.errors.length === 0) result.errors.push('No books found in this file.');
  return result;
}

const OPTIONS = { header: true, skipEmptyLines: true } as const;

/** Parse an uploaded export file. */
export function parseLibraryCsv(file: File): Promise<ParseResult> {
  return new Promise(resolve => {
    Papa.parse<Row>(file, {
      ...OPTIONS,
      complete: parsed => resolve(toResult(parsed)),
      error: error => resolve({
        success: false, source: null, books: [], totalRows: 0, processedRows: 0, skippedRows: 0,
        errors: [`Parse error: ${error.message}`],
      }),
    });
  });
}

/** Parse an export from a string. Used by the tests and the eval script. */
export function parseLibraryCsvString(content: string): ParseResult {
  return toResult(Papa.parse<Row>(content, OPTIONS));
}
