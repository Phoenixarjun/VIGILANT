package clients

import (
	"encoding/json"
	"google.golang.org/grpc/encoding"
)

type jsonCodec struct{}

func (c *jsonCodec) Marshal(v interface{}) ([]byte, error) {
	return json.Marshal(v)
}

func (c *jsonCodec) Unmarshal(data []byte, v interface{}) error {
	return json.Unmarshal(data, v)
}

func (c *jsonCodec) Name() string {
	return "json"
}

func (c *jsonCodec) String() string {
	return "json"
}

var _ encoding.Codec = (*jsonCodec)(nil)

var JsonCodec = &jsonCodec{}

func init() {
	encoding.RegisterCodec(JsonCodec)
}
