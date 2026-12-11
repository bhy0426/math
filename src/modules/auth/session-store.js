const { createHash } = require('node:crypto');
const { Store } = require('express-session');
const { Op } = require('sequelize');
const { WebSession } = require('../../models');

const sessionMaxAge = 4 * 60 * 60 * 1000;

function sessionKey(id) {
    return createHash('sha256').update(id).digest('hex');
}

function activeSession(tokenHash) {
    return {
        token_hash: tokenHash,
        revoked: false,
        expires_at: { [Op.gt]: new Date() },
    };
}

class MySqlSessionStore extends Store {
    get(id, callback) {
        WebSession.findOne({
            attributes: ['data'],
            where: activeSession(sessionKey(id)),
            raw: true,
        }).then((row) => callback(null, row?.data ?? null), callback);
    }

    set(id, data, callback) {
        this.save(id, data).then(() => callback(null), callback);
    }

    async save(id, data) {
        const tokenHash = sessionKey(id);
        const [, created] = await WebSession.findOrCreate({
            where: { token_hash: tokenHash },
            defaults: { data, expires_at: new Date(Date.now() + sessionMaxAge) },
        });
        // A concurrent request can finish after logout. It must never revive the revoked ID.
        if (!created) await WebSession.update({ data }, { where: activeSession(tokenHash) });
    }

    destroy(id, callback) {
        WebSession.update(
            { data: null, revoked: true, expires_at: new Date(Date.now() + sessionMaxAge) },
            { where: { token_hash: sessionKey(id), revoked: false } },
        ).then(() => callback(null), callback);
    }
}

function removeExpiredSessions() {
    return WebSession.destroy({ where: { expires_at: { [Op.lte]: new Date() } } });
}

module.exports = { MySqlSessionStore, sessionMaxAge, removeExpiredSessions };
