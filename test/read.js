'use strict'

const { describe, it } = require('mocha')
const assert = require('node:assert')
const http = require('node:http')
const request = require('supertest')

const read = require('../lib/read')

describe('read(req, res, next, parse, debug, options)', () => {
  describe('with a function limit', () => {
    it('should resolve the limit for each request', async () => {
      const server = createServer((req) => {
        return req.headers['x-tenant'] === 'large' ? '8kb' : '1kb'
      })
      const body = Buffer.alloc(2048, 'a')

      await Promise.all([
        request(server)
          .post('/')
          .set('Content-Type', 'text/plain')
          .set('X-Tenant', 'small')
          .send(body)
          .expect(413),
        request(server)
          .post('/')
          .set('Content-Type', 'text/plain')
          .set('X-Tenant', 'large')
          .send(body)
          .expect(200, '2048')
      ])
    })

    it('should pass through the original error', async () => {
      const expected = new Error('tenant limit lookup failed')
      let received

      const server = createServer(function () {
        throw expected
      }, function (err) {
        received = err
      })

      await request(server)
        .post('/')
        .set('Content-Type', 'text/plain')
        .send('hello')
        .expect(500)

      assert.strictEqual(received, expected)
    })
  })
})

function createServer (limit, onError) {
  const readOptions = {
    defaultCharset: 'utf-8',
    inflate: true,
    limit,
    shouldParse: () => true,
    verify: false
  }

  return http.createServer(function (req, res) {
    read(req, res, function (err) {
      if (err) {
        if (onError) onError(err)
        res.statusCode = err.status || 500
        res.end(err.message)
        return
      }

      res.end(String(req.body.length))
    }, (body) => body, () => {}, readOptions)
  })
}
