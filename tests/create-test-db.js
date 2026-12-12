// 시험 전용 로컬 DB만 준비한다. 기존 DB를 지우거나 운영 계정에 권한을 추가하지 않는다.
require('./database-env');
const { Sequelize } = require('sequelize');
const { sequelize } = require('../src/database');

async function createTestDatabase() {
    const { host, port, username, password, database } = sequelize.config;
    if (database !== 'mathsite_test' || !['localhost', '127.0.0.1'].includes(host))
        throw new Error('로컬 테스트 DB만 사용할 수 있습니다.');

    try {
        await sequelize.authenticate();
        return;
    } catch (error) {
        if (error.original?.code !== 'ER_BAD_DB_ERROR') throw error;
    }

    const server = new Sequelize('', username, password, {
        dialect: 'mysql',
        host,
        port,
        logging: false,
    });
    try {
        await server.getQueryInterface().createDatabase(database, {
            charset: 'utf8mb4',
            collate: 'utf8mb4_unicode_ci',
        });
    } finally {
        await server.close();
    }
}

module.exports = { createTestDatabase };

if (require.main === module)
    createTestDatabase()
        .catch((error) => {
            console.error('테스트 DB 준비 실패:', error.original?.code || error.name);
            process.exitCode = 1;
        })
        .finally(() => sequelize.close());
