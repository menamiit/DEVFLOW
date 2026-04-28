import mysql from 'mysql2/promise';

const databaseUrl = process.env.DATABASE_URL ?? 'mysql://root:password@localhost:3307/devflow';

export const pool = mysql.createPool(databaseUrl);
