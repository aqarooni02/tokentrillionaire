declare module 'sql.js' {
    export interface Database {
        run(sql: string, params?: any[]): void;
        exec(sql: string, params?: any[]): { columns: string[]; values: any[][] }[];
        export(): Uint8Array;
        close(): void;
    }

    export interface SqlJsStatic {
        Database: new (data?: ArrayLike<number>) => Database;
    }

    export type InitSqlJsStatic = (config?: {
        locateFile?: (file: string) => string;
    }) => Promise<SqlJsStatic>;

    const initSqlJs: InitSqlJsStatic;
    export default initSqlJs;
}
