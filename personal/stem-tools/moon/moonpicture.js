// Draws the lit moon on a canvas with WebGL. Several canvases can share the downloaded map.
const MoonPicture = (() => {
  const FRAGMENT = `precision highp float;varying vec2 q;
    uniform sampler2D surface,relief;uniform vec3 eye,sun,rt,up;uniform vec3 back;uniform float radius,px;
    void main(){
      vec2 d=q/radius;float r=length(d);
      vec2 e=r>.9999?d/r*.9999:d;float z=sqrt(1.-dot(e,e));
      vec3 n=normalize(rt*e.x+up*e.y+eye*z);
      // Two versions of the longitude, each joined where the other splits, so no seam shows on the far side.
      float lon=atan(n.y,n.x)/6.2831853+.5,lat=.5-asin(clamp(n.z,-1.,1.))/3.14159265,front=step(0.,n.x);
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
  const VERTEX = 'attribute vec2 p;varying vec2 q;void main(){q=p;gl_Position=vec4(p,0.,1.);}';
  const files = {};
  const image = url => files[url] ||= fetch(url).then(r => r.ok ? r.blob() : Promise.reject(r.status)).then(createImageBitmap);

  // back: background color as [r, g, b] from 0 to 1.
  return function (canvas, back) {
    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
    if (!gl) return { works: false, loaded: false, ready: Promise.resolve(), draw() {} };
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s);
    }
    gl.linkProgram(program); gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(corner); gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const spot = name => gl.getUniformLocation(program, name);
    const at = Object.fromEntries(['eye', 'sun', 'rt', 'up', 'radius', 'px'].map(n => [n, spot(n)]));
    gl.uniform3fv(spot('back'), back);
    const texture = async (url, unit, name) => {
      const bitmap = await image(url);
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bitmap); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(spot(name), unit);
    };
    const me = {
      works: true, loaded: false,
      ready: Promise.all([texture('moon/moon-surface.jpg', 0, 'surface'), texture('moon/moon-relief.jpg', 1, 'relief')]).then(() => { me.loaded = true; }),
      // v: directions from Moon.view. radius: 1 fills the canvas.
      // size: pixels across, only needed while the canvas is not on the page.
      draw(v, radius, size = canvas.clientWidth) {
        if (!me.loaded || !size) return;
        const w = Math.round(size * Math.min(devicePixelRatio || 1, 2));
        if (canvas.width !== w) canvas.width = canvas.height = w;
        gl.viewport(0, 0, w, w);
        gl.uniform3fv(at.eye, v.toEye); gl.uniform3fv(at.sun, v.toSun); gl.uniform3fv(at.rt, v.right); gl.uniform3fv(at.up, v.up);
        gl.uniform1f(at.radius, radius); gl.uniform1f(at.px, 3 / (w * radius));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    };
    return me;
  };
})();
