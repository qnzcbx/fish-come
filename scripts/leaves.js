// 仅在试铺脚本中挂载。直接混入已有地表，避免贴片悬空和深度闪烁。
async () => {
  const { T, scene } = study;
  const loader = new T.TextureLoader();
  async function source(id, layer) {
    const tex = await loader.loadAsync(
      "/.cache/vegetation/leaves/ScatteredLeaves" + id + "_1K-JPG_" + layer + ".jpg",
    );
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    if (layer === "Color") tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return { value: tex };
  }
  const [heap, heapMask, loose, looseMask] = await Promise.all(
    ["003", "006"].flatMap((id) =>
      ["Color", "Opacity"].map((k) => source(id, k)),
    ),
  );
  const bed = await source("009", "Color");
  const mat = scene
    .getObjectByName("banks")
    .children.find((o) => o.material.color.getHex() === 0x92a258).material;
  const amount = (study.amount = { value: 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      heap,
      heapMask,
      loose,
      looseMask,
      bed,
      amount,
    });
    s.vertexShader =
      "varying vec2 groundXZ;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ngroundXZ = position.xz;",
      );
    s.fragmentShader =
      `
      uniform sampler2D heap,heapMask,loose,looseMask,bed;
      uniform float amount;
      varying vec2 groundXZ;
    ` +
      s.fragmentShader.replace(
        "#include <map_fragment>",
        `
      #include <map_fragment>
      vec2 p=groundXZ;
      float noise=.10*sin(9.*p.x+sin(6.*p.y))+.12*sin(5.*p.y+p.x);
      float radius=length(p-vec2(-4.8,3.)) + noise;
      float wall=abs(p.y-5.14)+max(0.,-p.x)+max(0.,p.x-6.)+noise;
      float path=abs(p.x-1.11+.18*sin(2.*p.y));
      float pile=max(1.-smoothstep(.46,1.56,radius),
                     (1.-smoothstep(.21,.98,wall))*smoothstep(.48,.88,path));
      float edge=max(1.-smoothstep(1.,2.53,radius),
                     (1.-smoothstep(.56,2.,wall))*smoothstep(.29,.88,path));
      // 003 的密集落叶在图的右缘，沿墙脚展开。009 只在根部局部积厚。
      vec2 a=vec2(.994-.23*abs(p.y-5.1),p.x*.23);
      vec2 b=mat2(.5,.866,-.866,.5)*p/2.13;
      vec3 ground=diffuseColor.rgb;
      float root=length((p-vec2(-4.43,3.22))*vec2(.84,1.28))+noise;
      float mulch=1.-smoothstep(.3,1.18,root);
      ground=mix(ground,texture2D(bed,p/1.74).rgb*.81,mulch);
      ground=mix(ground,texture2D(heap,a).rgb*.96,pile*texture2D(heapMask,a).g);
      ground=mix(ground,texture2D(loose,b).rgb*vec3(.42,.62,.55),
                 edge*(.58+.3*sin(3.*p.x+p.y))*texture2D(looseMask,b).g);
      diffuseColor.rgb=mix(diffuseColor.rgb,ground,amount);
    `,
      );
  };
  mat.needsUpdate = true;
};
