// Draws the lit moon on a canvas with WebGL. Several canvases can share the downloaded map.
const MoonPicture = (() => {
  const FRAGMENT = `precision highp float;varying vec2 q;
    uniform sampler2D surface,relief;uniform vec3 eye,sun,rt,up;uniform vec3 back;uniform vec2 shape;uniform float radius,px;
    void main(){
      vec2 d=q*shape/radius;float r=length(d);
      vec2 e=r>.9999?d/r*.9999:d;float z=sqrt(1.-dot(e,e));
      vec3 n=normalize(rt*e.x+up*e.y+eye*z);
      // Two versions of the longitude, each joined where the other splits, so no seam shows on the far side.
      float lon=atan(n.y,n.x)/6.2831853+.5,lat=.5-atan(n.z,length(n.xy))/3.14159265,front=step(0.,n.x);
      vec2 uv=vec2(lon,lat),vv=vec2(fract(lon+.5)-.5,lat);
      vec3 east=normalize(vec3(-n.y,n.x,1e-5)),north=cross(n,east);
      vec2 s=(mix(texture2D(relief,vv),texture2D(relief,uv),front).rg*255.-128.)/127.*.35*2.;
      vec3 m=normalize(n-east*s.x-north*s.y);
      float flat0=dot(n,sun),mu0=max(dot(m,sun),0.)*smoothstep(-.02,.05,flat0),mu=max(z,.05);
      float light=mix(mu0,2.*mu0/(mu0+mu),.55);
      float a=mix(texture2D(surface,vv),texture2D(surface,uv),front).r;a=pow(a,1.5)*1.5;
      vec3 c=vec3(1.,.985,.955)*a*(light+.012);
      c=pow(c,vec3(1./1.35));
      gl_FragColor=vec4(mix(max(c,back*1.4),back,smoothstep(1.-px,1.+px,r)),1.);
    }`;
  // One close-up tile, laid over the picture above. Its shadows are part of the photograph, so it gets plain light only.
  const CLOSE = `precision highp float;varying vec2 q;
    uniform sampler2D tile;uniform vec3 eye,sun,rt,up;uniform vec2 shape,corner;uniform float radius,fade;
    void main(){
      vec2 e=q*shape/radius;float r=dot(e,e);if(r>.9999)discard;
      float z=sqrt(1.-r);vec3 n=normalize(rt*e.x+up*e.y+eye*z);
      vec2 at=vec2(degrees(atan(n.y,n.x))-corner.x,corner.y-degrees(atan(n.z,length(n.xy))));
      if(at.x<0.||at.y<0.||at.x>45.||at.y>45.)discard;
      float mu0=max(dot(n,sun),0.),light=mix(mu0,2.*mu0/(mu0+max(z,.05)),.55);
      float a=pow(texture2D(tile,(at+1.)/47.).r,1.5)*1.5;
      gl_FragColor=vec4(pow(vec3(1.,.985,.955)*a*(light+.012),vec3(1./1.35)),fade*smoothstep(.12,.35,z));
    }`;
  const VERTEX = 'attribute vec2 p;varying vec2 q;void main(){q=p;gl_Position=vec4(p,0.,1.);}';
  const files = {};
  const image = url => files[url] ||= fetch(url).then(r => r.ok ? r.blob() : Promise.reject(r.status)).then(createImageBitmap);

  // back: background color as [r, g, b] from 0 to 1.
  return function (canvas, back) {
    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
    if (!gl) return { works: false, loaded: false, ready: Promise.resolve(), draw() {} };
    const build = fragment => {
      const program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) {
        const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s);
      }
      gl.bindAttribLocation(program, 0, 'p'); gl.linkProgram(program); gl.useProgram(program);
      const spot = name => gl.getUniformLocation(program, name);
      return { program, spot, at: Object.fromEntries(['eye', 'sun', 'rt', 'up', 'shape', 'radius', 'px', 'corner', 'fade'].map(n => [n, spot(n)])) };
    };
    const whole = build(FRAGMENT), { spot, at } = whole;
    let close = null;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(spot('back'), back);
    const texture = async (url, unit, name) => {
      const bitmap = await image(url);
      gl.useProgram(whole.program); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bitmap); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(spot(name), unit);
    };
    const me = {
      works: true, loaded: false,
      ready: Promise.all([texture('moon/moon-surface.jpg?v=62d0ca63', 0, 'surface'), texture('moon/moon-relief.jpg?v=6559c2c4', 1, 'relief')]).then(() => { me.loaded = true; }),
      // v: directions from Moon.view. radius: 1 fills the canvas.
      // size: pixels across, only needed while the canvas is not on the page.
      // tall: height, when it is not square; a radius of 1 then fills the shorter side.
      // tiles: close-ups to lay on top, each { texture, lon, lat, fade } with lon and lat of its northwest corner.
      draw(v, radius, size = canvas.clientWidth, tall = size, tiles = []) {
        if (!me.loaded || !size || !tall) return;
        const scale = Math.min(devicePixelRatio || 1, 2), w = Math.round(size * scale), h = Math.round(tall * scale), least = Math.min(w, h);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        gl.viewport(0, 0, w, h); gl.useProgram(whole.program);
        gl.uniform2f(at.shape, w / least, h / least);
        gl.uniform3fv(at.eye, v.toEye); gl.uniform3fv(at.sun, v.toSun); gl.uniform3fv(at.rt, v.right); gl.uniform3fv(at.up, v.up);
        gl.uniform1f(at.radius, radius); gl.uniform1f(at.px, 3 / (least * radius));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (!tiles.length) return;
        gl.useProgram(close.program); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.activeTexture(gl.TEXTURE2);
        gl.uniform3fv(close.at.eye, v.toEye); gl.uniform3fv(close.at.sun, v.toSun); gl.uniform3fv(close.at.rt, v.right); gl.uniform3fv(close.at.up, v.up);
        gl.uniform2f(close.at.shape, w / least, h / least); gl.uniform1f(close.at.radius, radius);
        for (const t of tiles) {
          gl.bindTexture(gl.TEXTURE_2D, t.texture); gl.uniform2f(close.at.corner, t.lon, t.lat); gl.uniform1f(close.at.fade, t.fade);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        gl.disable(gl.BLEND);
      },
      async tile(url) {
        const bitmap = await fetch(url).then(r => r.ok ? r.blob() : Promise.reject(r.status)).then(createImageBitmap);
        if (!close) { close = build(CLOSE); gl.uniform1i(close.spot('tile'), 2); }
        const texture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, bitmap); bitmap.close();
        for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
        return texture;
      },
      drop(texture) { gl.deleteTexture(texture); }
    };
    return me;
  };
})();
