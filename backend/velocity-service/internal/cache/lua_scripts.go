package cache

const (
	VelocityScript = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local amount = tonumber(ARGV[3])
local tx_id = ARGV[4]
local limit = tonumber(ARGV[5])

local threshold = now - (window * 1000)

redis.call('ZREMRANGEBYSCORE', key, '-inf', threshold)

local current = redis.call('ZCARD', key)
if current >= limit then
    return {0, current, "0"}
end

local member = now .. ':' .. amount .. ':' .. tx_id
redis.call('ZADD', key, now, member)
redis.call('EXPIRE', key, window)

local total_spend = 0
local members = redis.call('ZRANGE', key, 0, -1)
for i = 1, #members do
    local m = members[i]
    local start = string.find(m, ':')
    if start then
        local amt_str = string.sub(m, start + 1)
        local end_pos = string.find(amt_str, ':')
        if end_pos then
            amt_str = string.sub(amt_str, 1, end_pos - 1)
        end
        local amt = tonumber(amt_str)
        if amt then
            total_spend = total_spend + amt
        end
    end
end

return {1, current + 1, tostring(total_spend)}
`
)
