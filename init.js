const fs = require("fs");
const path = require("path");
const pool = require("../config/db");

const initializeDatabase = async () => {
    try {
        const filePath = path.join(__dirname, "schema.sql");

        const sql = fs.readFileSync(filePath, "utf8");

        await pool.query(sql);

        console.log("Tables created successfully");

    } catch (error) {
        console.error("Error creating tables:", error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
};

initializeDatabase();