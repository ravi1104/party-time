const oracledb = require('oracledb');

async function run() {
  let connection;

  try {
    connection = await oracledb.getConnection({
      user: "ADMIN",
      password: "nkfkYYF:KDJF:IJKJf;djf900",
      connectString: "database1_high",
      configDir: "C:\\Users\\rry42\\Downloads\\Wallet_database1"
    });

    console.log("Connected!");

    const result = await connection.execute("select sysdate from dual");
    console.log(result.rows);

  } catch (err) {
    console.error(err);
  } finally {
    if (connection) {
      await connection.close();
    }
  }
}

run();